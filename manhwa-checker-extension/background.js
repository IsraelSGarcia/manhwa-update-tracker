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

function parseLatestChapterFromSite(htmlContent, item) {
  if (!htmlContent || !item.siteConfig || !item.siteConfig.latestChapterSelector) {
    console.warn(`[ManhwaChecker] Missing data for parsing ${item.title}`);
    return null;
  }
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(htmlContent, "text/html");
    const chapterElement = doc.querySelector(item.siteConfig.latestChapterSelector);

    if (chapterElement) {
      const chapterText = chapterElement.textContent.trim();
      const match = chapterText.match(/(\d+(\.\d+)?)/);
      if (match && match[1]) {
        return parseFloat(match[1]);
      }
      console.warn(`[ManhwaChecker] Could not extract chapter number from: "${chapterText}" for ${item.title}`);
    }
     else {
      console.warn(`[ManhwaChecker] Latest chapter element not found with selector "${item.siteConfig.latestChapterSelector}" for ${item.title} on ${item.url}`);
    }
  } catch (e) {
    console.error(`[ManhwaChecker] Error parsing latest chapter from site for ${item.title}:`, e);
  }
  return null;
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

    // Fetch user progress from site (if configured) - this part can remain if desired for auto-updating lastReadChapter
    try {
      const userProgressOnSite = await fetchUserLastReadChapterFromSite(item);
      if (userProgressOnSite !== null && userProgressOnSite > item.lastReadChapter) {
        console.log(`[ManhwaChecker-BG] Updating ${item.title} lastReadChapter from site data: ${userProgressOnSite}`);
        item.lastReadChapter = userProgressOnSite;
        // Note: This change to item.lastReadChapter will be saved later if saveManhwaList is called with the modified list
      }
    } catch (e) {
        console.error(`[ManhwaChecker-BG] Error fetching user progress for ${item.title}:`, e);
        // Continue checking even if user progress fetch fails
    }

    const htmlContent = await fetchHtml(item.url);
    if (!htmlContent) {
      console.error(`[ManhwaChecker-BG] Failed to fetch HTML for ${item.title} at ${item.url}`);
      errorsEncountered++;
      continue;
    }

    const latestChapterOnSite = parseLatestChapterFromSite(htmlContent, item);

    if (latestChapterOnSite !== null) {
      console.log(`[ManhwaChecker-BG] Site: ${item.title}, Latest: ${latestChapterOnSite}, You Read: ${item.lastReadChapter}`);
      if (latestChapterOnSite > item.lastReadChapter) {
        updatesFound++;
        newChapterDetails.push({
          id: item.id,
          title: item.title,
          url: item.url,
          lastReadChapter: item.lastReadChapter,
          latestChapterOnSite: latestChapterOnSite
        });
        console.log(`[ManhwaChecker-BG] New chapter found for ${item.title}: ${latestChapterOnSite}`);
      }
    } else {
      console.warn(`[ManhwaChecker-BG] Could not determine latest chapter for ${item.title} using selector '${item.siteConfig.latestChapterSelector}' on ${item.url}`);
      errorsEncountered++;
    }
  }

  // Save the list of manhwa (potentially with updated lastReadChapter values if user progress fetching was successful)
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