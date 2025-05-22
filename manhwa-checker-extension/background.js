const DEFAULT_MANHWA_LIST = [];

console.log("[ManhwaChecker-BG] Background script starting to load...");

// Test Bookmarks API availability on load
async function testBookmarksApiOnLoad() {
    if (typeof browser !== 'undefined' && browser.bookmarks) {
        try {
            const tree = await browser.bookmarks.getTree();
            console.log("[ManhwaChecker-BG] Bookmarks API test: Successfully fetched tree.", tree.length > 0 ? tree[0] : "Empty tree");
        } catch (e) {
            console.error("[ManhwaChecker-BG] Bookmarks API test: Error calling getTree():", e.message, e);
        }
    } else {
        console.error("[ManhwaChecker-BG] Bookmarks API test: browser.bookmarks is not available. typeof browser:", typeof browser, "typeof browser.bookmarks:", typeof browser?.bookmarks);
    }
}

// Call the test function when the background script loads
if (typeof browser !== 'undefined' && browser.runtime && browser.runtime.onInstalled) {
    browser.runtime.onInstalled.addListener(() => {
        testBookmarksApiOnLoad(); 
    });
} else {
    // Fallback for contexts where onInstalled might not be standard or if script is just reloaded
    testBookmarksApiOnLoad();
}

async function getManhwaList() {
  try {
    console.log("[ManhwaChecker-BG] Attempting to get manhwaList from browser.storage.local...");
    let data = await browser.storage.local.get("manhwaList");
    if (browser.runtime.lastError) {
      console.error("[ManhwaChecker-BG] Error during browser.storage.local.get:", browser.runtime.lastError);
      throw browser.runtime.lastError; // Propagate error
    }
    
    if (data && data.manhwaList) { // data.manhwaList could be an empty array
      console.log("[ManhwaChecker-BG] Successfully retrieved manhwaList from local storage:", data.manhwaList);
      return data.manhwaList;
    } else {
      console.log("[ManhwaChecker-BG] No manhwaList found in local storage. Initializing with an empty list.");
      await browser.storage.local.set({ manhwaList: DEFAULT_MANHWA_LIST }); // DEFAULT_MANHWA_LIST is []
      if (browser.runtime.lastError) {
        console.error("[ManhwaChecker-BG] Error setting initial empty list to local storage:", browser.runtime.lastError);
      }
      return DEFAULT_MANHWA_LIST;
    }
  } catch (error) {
    console.error("[ManhwaChecker-BG] Critical error in getManhwaList (local storage path):", error);
    return DEFAULT_MANHWA_LIST; // Return empty list on critical failure
  }
}

async function saveManhwaList(list) {
  try {
    console.log("[ManhwaChecker-BG] Attempting to save manhwaList to browser.storage.local:", list);
    await browser.storage.local.set({ manhwaList: list });
    if (browser.runtime.lastError) {
      console.error("[ManhwaChecker-BG] Error during browser.storage.local.set:", browser.runtime.lastError);
      throw browser.runtime.lastError; // Propagate error
    }
    console.log("[ManhwaChecker-BG] Manhwa list successfully saved to local storage.");
  } catch (error) {
    console.error("[ManhwaChecker-BG] Critical error saving manhwa list to local storage:", error);
    // No fallback here as local is our primary now
  }
}

async function fetchHtml(url) {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000); // 15 seconds timeout
    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(timeoutId);
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status} for ${url}`);
    }
    return await response.text();
  } catch (error) {
    console.error(`[ManhwaChecker] Error fetching ${url}:`, error);
    return null;
  }
}

// Helper function to fetch JSON data
async function fetchJson(url) {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000); // 15 seconds timeout
    const response = await fetch(url, { 
        signal: controller.signal,
        headers: { 'Accept': 'application/json' } 
    });
    clearTimeout(timeoutId);
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status} for ${url}`);
    }
    return await response.json();
  } catch (error) {
    console.error(`[ManhwaChecker-BG] Error fetching JSON from ${url}:`, error);
    return null;
  }
}

// Helper function to extract series slug from Omega Scans URL
function getOmegaScansSeriesSlug(url) {
    try {
        const path = new URL(url).pathname;
        const parts = path.split('/');
        // Expected URL structure: https://omegascans.org/series/series-slug
        if (parts.length >= 3 && parts[1] === 'series') {
            return parts[2];
        }
    } catch (e) {
        console.error(`[ManhwaChecker-BG] Error parsing Omega Scans URL for slug: ${url}`, e);
    }
    return null;
}

// Helper function to parse latest chapter from Omega Scans API
async function parseLatestChapterFromOmegaScansAPI(item) {
    const seriesSlug = getOmegaScansSeriesSlug(item.url);
    if (!seriesSlug) {
        console.warn(`[ManhwaChecker-BG] Omega Scans: Could not extract series slug from URL: ${item.url}`);
        return null;
    }

    // Step 1: Fetch series details to get the series_id
    const seriesDetailsUrl = `https://api.omegascans.org/series/${seriesSlug}`;
    console.log(`[ManhwaChecker-BG] Omega Scans: Fetching series details for ${item.title} from: ${seriesDetailsUrl}`);
    const seriesData = await fetchJson(seriesDetailsUrl);

    if (!seriesData) {
        console.warn(`[ManhwaChecker-BG] Omega Scans: Failed to fetch series details for slug '${seriesSlug}'.`);
        return null;
    }

    // Log the structure of seriesData to help identify the correct path to series_id
    // Common paths could be seriesData.id, seriesData.data.id, etc.
    console.log(`[ManhwaChecker-BG] Omega Scans: Received series details for ${item.title}:`, seriesData);
    
    const seriesId = seriesData.id; // Assuming the ID is directly at seriesData.id - ADJUST IF LOGS SHOW OTHERWISE

    if (!seriesId) {
        console.warn(`[ManhwaChecker-BG] Omega Scans: Could not extract series_id from series details for slug '${seriesSlug}'. Received data:`, seriesData);
        return null;
    }
    console.log(`[ManhwaChecker-BG] Omega Scans: Successfully extracted series_id ${seriesId} for ${item.title}`);

    // Step 2: Fetch chapters using the extracted series_id
    const chaptersApiUrl = `https://api.omegascans.org/chapter/query?page=1&perPage=1&series_id=${seriesId}`;
    console.log(`[ManhwaChecker-BG] Omega Scans: Fetching chapters for ${item.title} (ID: ${seriesId}) from: ${chaptersApiUrl}`);
    const chaptersResponse = await fetchJson(chaptersApiUrl);

    if (!chaptersResponse) {
        console.warn(`[ManhwaChecker-BG] Omega Scans: Failed to fetch chapters for series_id '${seriesId}'.`);
        return null;
    }

    // Expecting response: { meta: {...}, data: [ { id: ..., chapter_name: "Chapter X", ... } ] }
    if (chaptersResponse.data && Array.isArray(chaptersResponse.data) && chaptersResponse.data.length > 0) {
        const latestChapterEntry = chaptersResponse.data[0];
        if (latestChapterEntry && latestChapterEntry.chapter_name && typeof latestChapterEntry.chapter_name === 'string') {
            const nameMatch = latestChapterEntry.chapter_name.match(/Chapter\s*(\d+(\.\d+)?)/i);
            if (nameMatch && nameMatch[1]) {
                const numFromName = parseFloat(nameMatch[1]);
                if (!isNaN(numFromName)) {
                    console.log(`[ManhwaChecker-BG] Omega Scans: Found chapter ${numFromName} for ${item.title} via API.`);
                    return numFromName;
                }
            }
        }
    }
    console.warn(`[ManhwaChecker-BG] Omega Scans: No chapters found or invalid chapter format for ${item.title} (ID: ${seriesId}). Response:`, chaptersResponse);
    return null;
}

async function parseLatestChapterFromSite(htmlContent, item) {
  // Ensure item and item.siteConfig exist. htmlContent can be null if API is used.
  if (!item || !item.siteConfig) {
    console.warn(`[ManhwaChecker-BG] Missing item or siteConfig for parsing.`);
    return null;
  }
  
  console.log(`[ManhwaChecker-BG] Attempting to parse latest chapter for: ${item.title} from ${item.url}`);

  // Special handling for Omega Scans using their API
  if (item.url.includes("omegascans.org")) {
    console.log(`[ManhwaChecker-BG] Omega Scans detected for ${item.title}. Attempting direct API fetch (slug -> series_id -> chapters).`);
    const apiChapter = await parseLatestChapterFromOmegaScansAPI(item);
    if (apiChapter !== null) {
        return apiChapter; // Return immediately if API call is successful
    }
    console.warn(`[ManhwaChecker-BG] Omega Scans API (direct method) failed for ${item.title}. No HTML fallback for Omega Scans currently.`);
    // If the direct API method fails, we are not currently falling back to HTML parsing for Omega Scans
    // because the __NEXT_DATA__ approach was unreliable and generic parsing was ineffective.
    return null; 
  }

  // If not Omega Scans, or if Omega Scans API failed AND htmlContent is available for fallback
  if (!htmlContent) {
    console.warn(`[ManhwaChecker-BG] Missing HTML content for parsing ${item.title} (and not a successful Omega Scans API call).`);
    return null;
  }

  const { latestChapterSelector } = item.siteConfig;
  let foundChapter = null;

  // 1. Try CSS Selector First (if provided)
  if (latestChapterSelector && latestChapterSelector.trim() !== "") {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(htmlContent, "text/html");
      const chapterElements = doc.querySelectorAll(latestChapterSelector); // Use querySelectorAll to handle multiple matches
      
      let highestChapterFromSelector = -1;

      if (chapterElements.length > 0) {
        chapterElements.forEach(element => {
            const chapterText = element.textContent.trim();
            // Regex to find numbers (including decimals like 10.5 or 123)
            // It will also match parts of version numbers like in "Chapter 1.2.3" -> will find 1.2
            const match = chapterText.match(/(\d+(\.\d+)?)/);
            if (match && match[1]) {
                const num = parseFloat(match[1]);
                if (num > highestChapterFromSelector) {
                    highestChapterFromSelector = num;
                }
            }
        });

        if (highestChapterFromSelector !== -1) {
            foundChapter = highestChapterFromSelector;
            console.log(`[ManhwaChecker-BG] Found chapter ${foundChapter} for ${item.title} using CSS selector: ${latestChapterSelector}`);
            return foundChapter;
        }
      } else {
        console.warn(`[ManhwaChecker-BG] CSS selector "${latestChapterSelector}" found no elements for ${item.title} on ${item.url}`);
      }
    } catch (e) {
      console.error(`[ManhwaChecker-BG] Error using CSS selector for ${item.title}:`, e);
      // Proceed to generic text search if selector fails
    }
  }

  // 2. Generic Text Search as Fallback (if no selector or selector failed/found nothing usable)
  console.log(`[ManhwaChecker-BG] CSS selector for ${item.title} was not provided or failed. Attempting generic text search.`);
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(htmlContent, "text/html");
    
    // Remove script and style elements to reduce noise
    doc.querySelectorAll('script, style, noscript, iframe, head').forEach(el => el.remove());
    
    const bodyText = doc.body ? doc.body.textContent : htmlContent; // Fallback to full htmlContent if body is weird

    // Keywords and regex for chapters. 
    // Includes common terms and looks for numbers (integer or decimal) after them.
    // \b is for word boundaries to avoid matching things like "anotherchapter".
    // The regex tries to capture the number (group 1: integer, group 3: optional decimal part)
    const chapterRegex = new RegExp(
        '(?:\\b(?:Chapter|Ch\\.|Ch|Episode|Ep\\.|Ep|Capítulo|Capitulo|Cap\\.|Cap|ตอนที่|ตอน)\\s*\\:?\\s*)(\\d+)(?:\\.(\\d+))?',
        'gi' // global, case-insensitive
    );

    let potentialChapters = [];
    let match;
    while ((match = chapterRegex.exec(bodyText)) !== null) {
        let chapterNumberString = match[1];
        if (match[2]) { // If there's a decimal part like in "Chapter 10.5"
            chapterNumberString += "." + match[2];
        }
        const chapterNum = parseFloat(chapterNumberString);
        if (!isNaN(chapterNum)) {
            potentialChapters.push(chapterNum);
        }
    }

    if (potentialChapters.length === 0) {
      console.log(`[ManhwaChecker-BG] Generic text search found no chapter numbers for ${item.title}.`);
      return null;
    }

    // De-duplicate and sort in descending order
    const uniqueChapters = [...new Set(potentialChapters)].sort((a, b) => b - a);
    console.log(`[ManhwaChecker-BG] Unique potential chapters for ${item.title} (generic search):`, uniqueChapters);

    // 3. Heuristic Validation
    for (const potentialLatest of uniqueChapters) {
      const N = Math.floor(potentialLatest); // Integer part for checking sequence

      if (N <= 2) { // For very early chapters, assume it's likely correct
        console.log(`[ManhwaChecker-BG] Generic search: Validated ${potentialLatest} for ${item.title} (early chapter).`);
        return potentialLatest;
      }

      // Check for presence of N-1 or N-2 in the *entire set* of unique chapters found
      // (not just uniqueChapters array, but any number found by regex before unique filter)
      const precedingFound = uniqueChapters.some(ch => Math.floor(ch) === N - 1 || Math.floor(ch) === N - 2);
      
      if (precedingFound) {
        console.log(`[ManhwaChecker-BG] Generic search: Validated ${potentialLatest} for ${item.title} (found preceding chapter(s) like ${N-1} or ${N-2}).`);
        return potentialLatest;
      }
    }

    console.log(`[ManhwaChecker-BG] Generic search for ${item.title} found chapters, but none passed heuristic validation (e.g., ${uniqueChapters[0]} lacked preceding chapters). Returning highest found as best guess if any.`);
    // If no chapter passes heuristic, but we did find chapters, return the highest one as a last resort.
    // This behavior can be debated - maybe return null if heuristic fails?
    // For now, let's return the highest found if heuristic doesn't strictly validate, but chapters were found.
    if (uniqueChapters.length > 0) {
        console.warn(`[ManhwaChecker-BG] Heuristic failed for ${item.title}, but returning highest found: ${uniqueChapters[0]}`);
        return uniqueChapters[0];
    }

  } catch (e) {
    console.error(`[ManhwaChecker-BG] Error during generic text search for ${item.title}:`, e);
  }

  console.log(`[ManhwaChecker-BG] Could not determine latest chapter for ${item.title} by any method.`);
  return null; // If neither selector nor generic search yields a result
}

// New function to get the latest chapter read from browser history for a specific series URL
async function getChapterFromHistory(seriesUrl, seriesTitle) {
    if (typeof browser === "undefined" || typeof browser.history === "undefined") {
        console.warn("[ManhwaChecker-BG] History API not available. Cannot fetch chapter from history.");
        return null;
    }

    let highestChapterFromHistory = null;
    try {
        const urlObj = new URL(seriesUrl);
        const baseDomain = urlObj.hostname;
        
        // Default to seriesTitle for searchText, as it's generally more effective for finding relevant history items.
        // Fallback to baseDomain if seriesTitle is unavailable.
        let searchText = seriesTitle || baseDomain;

        if (baseDomain.includes("bato.to")) {
            // Refine searchText for Bato.to to be more specific (e.g., first few words of the title)
            searchText = seriesTitle ? seriesTitle.split(' ').slice(0, 3).join(' ') : baseDomain;
            console.log(`[ManhwaChecker-BG] History Check: Using Bato.to specific search text: "${searchText}" for series "${seriesTitle}"`);
        } else {
            // For non-Bato.to sites, using the seriesTitle is generally a good approach.
            // We can add a log to see what searchText is being used for these sites.
            console.log(`[ManhwaChecker-BG] History Check: Using generic search text: "${searchText}" for series "${seriesTitle}" (URL: ${seriesUrl})`);
        }

        const historyItems = await browser.history.search({
            text: searchText, 
            maxResults: 1000, 
            startTime: 0 
        });

        const chapterRegex = /(?:chapter|ch|ep|episode|capitulo|cap|ตอนที่|ตอน)[\s\-\/_]*(\d+(\.\d+)?)/gi;
        let potentialChapters = [];

        for (const hItem of historyItems) {
            // Only consider items that are likely related to the specific series URL or title.
            const itemTitleLower = seriesTitle.toLowerCase();
            const hItemTitleLower = (hItem.title || '').toLowerCase();

            // Refined filter: check if history item title contains a good portion of the series title 
            // OR the main part of the domain name. This is a secondary check after browser.history.search.
            const seriesTitleSubstr = itemTitleLower.substring(0, Math.min(itemTitleLower.length, 10));
            const domainMainPart = baseDomain.split('.')[0].toLowerCase();

            if (!hItemTitleLower.includes(seriesTitleSubstr) && 
                !hItemTitleLower.includes(domainMainPart)) {
                 // console.log(`[ManhwaChecker-BG] History Check: Skipping (filter) history item: "${hItem.title}" for series "${seriesTitle}"`);
                continue;
            }
            
            const textsToParse = [];
            if (hItem.title) {
                textsToParse.push(hItem.title);
            }

            // For non-Bato sites, also consider the URL for parsing chapter numbers.
            // For Bato sites, we strictly use the title (already pushed) to avoid parsing chapter IDs from URLs.
            if (hItem.url && !baseDomain.includes("bato.to")) {
                textsToParse.push(hItem.url);
            }
            
            if (textsToParse.length === 0) {
                // console.log(`[ManhwaChecker-BG] History Check: No text (title/URL) to parse for ${hItem.url} associated with ${seriesTitle}`);
                continue;
            }

            for (const currentText of textsToParse) {
                chapterRegex.lastIndex = 0; // Reset regex state for each new text
                let match;
                while ((match = chapterRegex.exec(currentText)) !== null) {
                    const chapterNum = parseFloat(match[1]);
                    if (!isNaN(chapterNum)) {
                        potentialChapters.push(chapterNum);
                    }
                }
            }
        }

        if (potentialChapters.length > 0) {
            highestChapterFromHistory = Math.max(...potentialChapters);
            console.log(`[ManhwaChecker-BG] History Check: For ${seriesTitle}, found highest chapter ${highestChapterFromHistory} in recent history.`);
        } else {
            console.log(`[ManhwaChecker-BG] History Check: For ${seriesTitle}, no specific chapter numbers found in recent history for URL ${seriesUrl}.`);
        }

    } catch (e) {
        console.error(`[ManhwaChecker-BG] Error searching history for ${seriesTitle} (${seriesUrl}):`, e);
    }
    return highestChapterFromHistory;
}

async function fetchUserLastReadChapterFromSite(item) {
   if (!item.siteConfig.userProgress || item.siteConfig.userProgress.type === 'none') {
    return null; // Not configured or disabled for this site
  }
  // This part is highly conceptual and needs actual implementation per site
  // It requires injecting a content script to access the page's localStorage/cookies
  console.warn(`[ManhwaChecker] fetchUserLastReadChapterFromSite for ${item.title} is not fully implemented. It requires site-specific logic and content scripts.`);
  
  if (item.siteConfig.userProgress.type === 'localStorage' && item.siteConfig.userProgress.key) {
    try {
      // This approach of executeScript is simplistic and might not work for all scenarios.
      // For accessing a specific page's localStorage, it's better to have a content script 
      // declared in manifest.json that runs on the target pages, and use message passing.
      // However, for a direct attempt (if the tab is active or we open one):
      let tabs = await browser.tabs.query({url: item.url}); // Try to find an already open tab
      let targetTabId = null;
      if (tabs && tabs.length > 0) {
        targetTabId = tabs[0].id;
      } else {
        // If no tab is open, this specific executeScript call won't work as intended
        // without first creating and focusing a tab with item.url.
        // This part would need more robust handling for a real-world scenario.
        console.warn(`[ManhwaChecker] No active tab found for ${item.url} to execute script for localStorage.`);
        // return null; // Or attempt to open a tab, then run - complexifies things quickly
      }

      if (targetTabId) { // Only proceed if we have a tab ID
        const results = await browser.tabs.executeScript(targetTabId, { 
          code: `localStorage.getItem('${item.siteConfig.userProgress.key}');`
        });
        if (results && results[0]) {
          const chapter = parseFloat(results[0]);
          return isNaN(chapter) ? null : chapter;
        }
      }
    } catch (e) {
      console.error(`[ManhwaChecker] Error trying to get localStorage for ${item.title}:`, e);
      console.warn(`[ManhwaChecker] Ensure host permissions are granted for ${item.url} and that the site is accessible for script execution.`);
    }
  }
  return null;
}

async function checkAllManhwa() {
  console.log("[ManhwaChecker-BG] Starting checkAllManhwa...");
  let manhwaList = await getManhwaList();
  let updatesFound = 0;
  let errorsEncountered = 0;
  let newChapterDetails = []; // Store details of series with new chapters

  // Clear previous updates before starting a new check
  try {
    await browser.storage.local.set({ newChapterUpdates: [] });
    console.log("[ManhwaChecker-BG] Cleared previous newChapterUpdates.");
  } catch (e) {
    console.error("[ManhwaChecker-BG] Error clearing previous newChapterUpdates:", e);
  }

  for (let i = 0; i < manhwaList.length; i++) {
    const item = manhwaList[i];
    console.log(`[ManhwaChecker-BG] Checking ${item.title}...`);

    // Step 1: Update item.lastReadChapter from browser history if a newer chapter is found
    let lastReadChapterBeforeHistoryCheck = item.lastReadChapter;
    try {
        const chapterFromHistory = await getChapterFromHistory(item.url, item.title);
        if (chapterFromHistory !== null && chapterFromHistory > item.lastReadChapter) {
            console.log(`[ManhwaChecker-BG] History Update: For ${item.title}, updating stored lastReadChapter from ${item.lastReadChapter} to ${chapterFromHistory} based on history.`);
            manhwaList[i].lastReadChapter = chapterFromHistory; // Update the item in the list directly
        } else if (chapterFromHistory !== null) {
            console.log(`[ManhwaChecker-BG] History Check: For ${item.title}, chapter from history (${chapterFromHistory}) is not newer than stored (${item.lastReadChapter}). No update to stored value from history.`);
        }
    } catch (e) {
        console.error(`[ManhwaChecker-BG] Error checking history for ${item.title}:`, e);
    }
    // The effectiveLastReadChapter for this check is now simply item.lastReadChapter, which might have just been updated by history.
    let effectiveLastReadChapter = manhwaList[i].lastReadChapter; 

    // Step 2: Fetch user progress from site (if configured) - this is separate
    // This can further update item.lastReadChapter if the site itself has newer progress.
    try {
      const userProgressOnSite = await fetchUserLastReadChapterFromSite(item); // item here still refers to manhwaList[i]
      if (userProgressOnSite !== null && userProgressOnSite > manhwaList[i].lastReadChapter) {
        console.log(`[ManhwaChecker-BG] Site Progress Update: For ${item.title}, updating stored lastReadChapter from ${manhwaList[i].lastReadChapter} to ${userProgressOnSite} based on site data.`);
        manhwaList[i].lastReadChapter = userProgressOnSite; // Update the item in the list
        effectiveLastReadChapter = userProgressOnSite; // Also update effective for this check if site is even newer
      }
    } catch (e) {
        console.error(`[ManhwaChecker-BG] Error fetching user progress from site for ${item.title}:`, e);
    }

    // Step 3: Fetch HTML from the live site
    const htmlContent = await fetchHtml(item.url);
    if (!htmlContent) {
      console.error(`[ManhwaChecker-BG] Failed to fetch HTML for ${item.title} at ${item.url}`);
      errorsEncountered++;
      continue;
    }

    // Step 4: Parse the latest chapter available on the site
    const latestChapterOnSite = await parseLatestChapterFromSite(htmlContent, item);

    // Step 5: Compare and store update if new chapter found
    if (latestChapterOnSite !== null) {
      console.log(`[ManhwaChecker-BG] Site: ${item.title}, Latest: ${latestChapterOnSite}, You Read (effective): ${effectiveLastReadChapter}`);
      if (latestChapterOnSite > effectiveLastReadChapter) {
        updatesFound++;
        newChapterDetails.push({
          id: item.id,
          title: item.title,
          url: item.url,
          lastReadChapter: effectiveLastReadChapter, // Use effectiveLastReadChapter for the update notification
          latestChapterOnSite: latestChapterOnSite
        });
        console.log(`[ManhwaChecker-BG] New chapter found for ${item.title}: ${latestChapterOnSite} (you effectively read ${effectiveLastReadChapter})`);
      }
    } else {
      console.warn(`[ManhwaChecker-BG] Could not determine latest chapter for ${item.title} using selector '${item.siteConfig.latestChapterSelector || 'N/A'}' on ${item.url}`);
      errorsEncountered++;
    }
  }

  // Save the list of manhwa (potentially with updated lastReadChapter values if site progress fetching was successful)
  await saveManhwaList(manhwaList); 

  let overallStatusMessage = "";
  if (updatesFound > 0) {
    try {
      await browser.storage.local.set({ newChapterUpdates: newChapterDetails });
      console.log("[ManhwaChecker-BG] Stored newChapterUpdates:", newChapterDetails);
      overallStatusMessage = `${updatesFound} series have new chapters! Click 'View New Chapters' to see them.`;
    } catch (e) {
      console.error("[ManhwaChecker-BG] Error storing newChapterUpdates:", e);
      overallStatusMessage = `Found ${updatesFound} updates, but error storing details. Check console.`;
      errorsEncountered++; // Count this as an error for status reporting
    }
  } else if (errorsEncountered > 0) {
    overallStatusMessage = `Finished. No new chapters. ${errorsEncountered} error(s) during check. Check console.`;
  } else {
    overallStatusMessage = "No new chapters found for any series.";
  }
  
  console.log(`[ManhwaChecker-BG] checkAllManhwa finished. Status: ${overallStatusMessage}`);
  return { status: overallStatusMessage, updates: updatesFound, error: errorsEncountered > 0 };
}

console.log("[ManhwaChecker] Background script loaded and ready.");

// --- New function to handle bookmark folder checking ---
async function processBookmarkFolder(folderId) {
    console.log(`[ManhwaChecker] Processing bookmark folder ID: ${folderId}`);
    
    if (typeof browser === "undefined" || typeof browser.bookmarks === "undefined") {
        console.error("[ManhwaChecker-BG] processBookmarkFolder: browser.bookmarks API is not available. Cannot proceed.");
        return { status: "Error: Bookmarks API not available in this environment.", error: true };
    }

    let checkedCount = 0;
    let foundCount = 0;

    try {
        const bookmarkItems = await browser.bookmarks.getChildren(folderId);
        for (const bookmark of bookmarkItems) {
            if (bookmark.url) { // Only process actual bookmarks, not subfolders for now
                checkedCount++;
                console.log(`[ManhwaChecker] Checking bookmark: ${bookmark.title} - ${bookmark.url}`);
                
                // 1. Basic History Search (Proof of Concept)
                try {
                    const urlHostname = new URL(bookmark.url).hostname;
                    // Search for history items related to this bookmark's domain
                    const historyItems = await browser.history.search({
                        text: urlHostname, // Search for the domain
                        maxResults: 20,    // Get a few recent results
                        startTime: 0       // Search all history
                    });

                    console.log(`  [History for ${bookmark.title} (${urlHostname})]:`);
                    if (historyItems.length > 0) {
                        historyItems.forEach(hItem => {
                            console.log(`    - ${hItem.title} (${hItem.url}) - Last Visited: ${new Date(hItem.lastVisitTime)}`);
                            // TODO: Advanced - Parse hItem.title or hItem.url for chapter numbers
                        });
                    } else {
                        console.log(`    No relevant history found for domain ${urlHostname}.`);
                    }
                } catch(e) {
                    console.error(`  Error searching history for ${bookmark.title}:`, e);
                }

                // 2. TODO: Fetch actual bookmarked URL (item.url)
                // const htmlContent = await fetchHtml(bookmark.url);
                // if (htmlContent) {
                //     // 3. TODO: Parse latest chapter from htmlContent
                //     //    This needs a strategy for selectors. For now, we can't assume DEFAULT_MANHWA_LIST structure applies.
                //     console.log(`    Successfully fetched HTML for ${bookmark.title}. (Parsing not yet implemented here)`);
                // }
                foundCount++; // Placeholder, will be based on actual new chapters later
            }
        }
        return { status: `Checked ${checkedCount} bookmarks. (Details in console). Further processing not yet implemented.`, checked: checkedCount, found: foundCount, error: false };
    } catch (e) {
        console.error(`[ManhwaChecker] Error processing bookmark folder ${folderId}:`, e);
        return { status: `Error processing folder: ${e.message}`, error: true };
    }
}

browser.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.command === "checkManhwa") {
    console.log("[ManhwaChecker-BG] Received command to check manhwa from popup (using stored list).");
    checkAllManhwa().then(responseDetails => {
      sendResponse(responseDetails);
    }).catch(error => {
      console.error("[ManhwaChecker-BG] Error during checkAllManhwa:", error);
      sendResponse({ status: "Error: " + error.message, error: true, updates: 0 });
    });
    return true; 
  } else if (request.command === "checkBookmarkFolder") {
    console.log(`[ManhwaChecker-BG] Received command to check bookmark folder: ${request.folderId}`);
    processBookmarkFolder(request.folderId).then(responseDetails => {
        sendResponse(responseDetails);
    }).catch(error => {
        console.error("[ManhwaChecker-BG] Error during processBookmarkFolder:", error);
        sendResponse({ status: "Error processing bookmark folder: " + error.message, error: true });
    });
    return true; // Respond asynchronously
  }
  // No more "importBookmarkFolder" command handler
}); 