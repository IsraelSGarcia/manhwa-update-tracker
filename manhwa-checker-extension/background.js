const DEFAULT_MANHWA_LIST = [];

async function getManhwaList() {
  try {
    let data = await browser.storage.local.get("manhwaList");
    if (browser.runtime.lastError) {
      throw browser.runtime.lastError; 
    }
    
    if (data && data.manhwaList) { 
      return data.manhwaList;
    } else {
      await browser.storage.local.set({ manhwaList: DEFAULT_MANHWA_LIST }); 
      if (browser.runtime.lastError) {
        // Error setting initial list
      }
      return DEFAULT_MANHWA_LIST;
    }
  } catch (error) {
    return DEFAULT_MANHWA_LIST; 
  }
}

async function saveManhwaList(list) {
  try {
    await browser.storage.local.set({ manhwaList: list });
    if (browser.runtime.lastError) {
      throw browser.runtime.lastError; 
    }
  } catch (error) {
    // Critical error saving
  }
}

async function fetchHtml(url) {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000); 
    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(timeoutId);
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status} for ${url}`);
    }
    return await response.text();
  } catch (error) {
    return null;
  }
}

// Helper function to fetch JSON data
async function fetchJson(url) {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000); 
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
    return null;
  }
}

// Helper function to extract series slug from Omega Scans URL
function getOmegaScansSeriesSlug(url) {
    try {
        const path = new URL(url).pathname;
        const parts = path.split('/');
        if (parts.length >= 3 && parts[1] === 'series') {
            return parts[2];
        }
    } catch (e) {
        // Error parsing slug
    }
    return null;
}

// Helper function to parse latest chapter from Omega Scans API (LOGGING VERSION)
async function parseLatestChapterFromOmegaScansAPI(item) {
    const seriesSlug = getOmegaScansSeriesSlug(item.url);
    if (!seriesSlug) {
        return null;
    }

    const seriesDetailsUrl = `https://api.omegascans.org/series/${seriesSlug}`;
    const seriesData = await fetchJson(seriesDetailsUrl);

    if (!seriesData) {
        return null;
    }
    
    const seriesId = seriesData.id; 

    if (!seriesId) {
        return null;
    }

    // Fetch up to 5 latest chapters to check for non-premium ones
    const chaptersApiUrl = `https://api.omegascans.org/chapter/query?page=1&perPage=5&series_id=${seriesId}`;
    const chaptersResponse = await fetchJson(chaptersApiUrl);

    if (!chaptersResponse || !chaptersResponse.data || !Array.isArray(chaptersResponse.data) || chaptersResponse.data.length === 0) {
        return null;
    }

    // Iterate through fetched chapters to find the latest non-premium one
    for (const chapterEntry of chaptersResponse.data) {
        // A chapter is premium if its price is greater than 0.
        const isPremium = chapterEntry.price !== undefined && chapterEntry.price > 0;

        if (!isPremium && chapterEntry.chapter_name && typeof chapterEntry.chapter_name === 'string') {
            const nameMatch = chapterEntry.chapter_name.match(/Chapter\s*(\d+(\.\d+)?)/i);
            if (nameMatch && nameMatch[1]) {
                const numFromName = parseFloat(nameMatch[1]);
                if (!isNaN(numFromName)) {
                    return numFromName; // Return the first non-premium chapter number found
                }
            }
        }
    }
    // If all fetched chapters are premium or no valid chapter number found
    return null;
}

// New function to parse chapter by opening the URL in a new, inactive tab
async function parseChapterInNewTab(item) {
  console.log(`[DEBUG parseChapterInNewTab] Called for ${item.url}`);
  return new Promise(async (resolve, reject) => {
    let tempTabId = null;
    const onTabUpdatedListener = (tabId, changeInfo, tab) => {
      if (tabId === tempTabId && changeInfo.status === 'complete') {
        console.log(`[DEBUG parseChapterInNewTab] Tab ${tabId} loaded complete for ${item.url}. Sending message to content script.`);
        browser.tabs.sendMessage(tabId, {
          command: "parseManhwaPageInTab",
          selector: item.siteConfig.latestChapterSelector, // Send configured selector
          tabToParseId: tabId // <<< ADDED THIS LINE
        }).then(response => {
          console.log(`[DEBUG parseChapterInNewTab] Response from content script for ${item.url}:`, response);
          if (browser.runtime.lastError) {
            console.error(`[DEBUG parseChapterInNewTab] Error sending message or receiving response for ${item.url}:`, browser.runtime.lastError.message);
            resolve(null); // Resolve with null on error
          } else if (response && response.chapter !== undefined) {
            resolve(response.chapter);
          } else {
            console.warn(`[DEBUG parseChapterInNewTab] Invalid or no response from content script for ${item.url}.`);
            resolve(null);
          }
        }).catch(err => {
          console.error(`[DEBUG parseChapterInNewTab] Error in sendMessage promise for ${item.url}:`, err.message);
          resolve(null);
        }).finally(() => {
          browser.tabs.onUpdated.removeListener(onTabUpdatedListener); // Remove listener
          // Tab closing is now handled by the 'closeSelf' message from content_script,
          // so no direct tab removal here in the finally block of parseChapterInNewTab.
          // The tempTabId is still cleared if it was set.
          if (tempTabId) {
            // console.log(`[DEBUG parseChapterInNewTab] Tab ${tempTabId} processing finished. Closure handled by content_script via closeSelf.`);
            tempTabId = null;
          }
        });
      }
    };

    try {
      browser.tabs.onUpdated.addListener(onTabUpdatedListener);
      const createdTab = await browser.tabs.create({ url: item.url, active: false });
      tempTabId = createdTab.id;
      console.log(`[DEBUG parseChapterInNewTab] Created inactive tab ${tempTabId} for ${item.url}`);
      // Add a timeout in case the tab never completes or content script fails to respond
      setTimeout(() => {
        if (tempTabId) { // If tab still exists and listener hasn't cleaned up
          console.warn(`[DEBUG parseChapterInNewTab] Timeout waiting for tab or content script for ${item.url}.`);
          browser.tabs.onUpdated.removeListener(onTabUpdatedListener);
          // No direct tab removal on timeout here either; rely on content script's finally block to send closeSelf
          // or if it never even loaded/sent a message, the tab might remain (edge case).
          // For now, let's assume content script will always try to send closeSelf.
          // console.log(`[DEBUG parseChapterInNewTab] Tab ${tempTabId} for ${item.url} timed out. Closure relies on content_script.`);
          tempTabId = null;
          resolve(null); // Resolve with null on timeout
        }
      }, 30000); // 30 second timeout
    } catch (error) {
      console.error(`[DEBUG parseChapterInNewTab] Error creating tab or setting up listener for ${item.url}:`, error.message);
      if (tempTabId) {
        browser.tabs.remove(tempTabId).catch(e => console.warn(`[DEBUG parseChapterInNewTab] Failed to remove tab on error ${tempTabId}:`, e.message));
      }
      browser.tabs.onUpdated.removeListener(onTabUpdatedListener);
      resolve(null); // Resolve with null on error
    }
  });
}

async function parseLatestChapterFromSite(htmlContent, item) {
  console.log(`[DEBUG] parseLatestChapterFromSite CALLED for URL: ${item ? item.url : 'ITEM_UNDEFINED'}, Title: ${item ? item.title : 'ITEM_UNDEFINED'}`);
  if (!item || !item.siteConfig) {
    console.log("[DEBUG] parseLatestChapterFromSite: Exiting early - item or item.siteConfig is null/undefined.");
    return null;
  }
  
  // OmegaScans uses its API, so it bypasses the tab parsing logic for now.
  if (item.url.includes("omegascans.org")) {
    const apiChapter = await parseLatestChapterFromOmegaScansAPI(item);
    if (apiChapter !== null) {
        return apiChapter; 
    }
    return null; 
  }

  // For sites that need tab-based parsing, htmlContent will be null if called from checkAllManhwa directly
  // This function will now primarily be the fallback if tab-based parsing isn't used OR if it fails and somehow htmlContent is passed.
  if (!htmlContent) { 
    // This condition is less relevant if tab-parsing sites skip calling this with HTML.
    console.log(`[DEBUG] parseLatestChapterFromSite: htmlContent is null for ${item.url}. This is expected if it's a tab-parse site and called directly by checkAllManhwa initially.`);
    return null;
  }

  const { latestChapterSelector } = item.siteConfig;
  const chapterNumberRegex = /(\d+(\.\d+)?)/; // General regex for chapter numbers

  if (latestChapterSelector && latestChapterSelector.trim() !== "") {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(htmlContent, "text/html");
      const chapterElements = doc.querySelectorAll(latestChapterSelector); 
      
      let highestChapterFromSelector = -1;

      if (chapterElements.length > 0) {
        chapterElements.forEach(element => {
            let num = -1;
            const textContent = element.textContent.trim();
            const textMatch = textContent.match(chapterNumberRegex);
            if (textMatch && textMatch[1]) {
                num = parseFloat(textMatch[1]);
            }

            if (num === -1 && element.tagName === 'A' && element.hasAttribute('href')) {
                const hrefContent = element.getAttribute('href');
                const hrefMatch = hrefContent.match(chapterNumberRegex);
                if (hrefMatch && hrefMatch[1]) {
                    num = parseFloat(hrefMatch[1]);
                }
            }

            if (num > highestChapterFromSelector) {
                highestChapterFromSelector = num;
            }
        });

        if (highestChapterFromSelector !== -1) {
            console.log(`[DEBUG parseLatestChapterFromSite] For ${item.url}, CSS selector found (direct HTML): ${highestChapterFromSelector}`);
            return highestChapterFromSelector; 
        }
      }
    } catch (e) {
      console.error(`[DEBUG parseLatestChapterFromSite] For ${item.url}, CSS selector error (direct HTML): ${e.message}`);
    }
  }

  // Generic parsing if selector fails or is not provided
  console.log(`[DEBUG parseLatestChapterFromSite] For ${item.url}, falling back to generic parsing (direct HTML).`);
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(htmlContent, "text/html");
    
    doc.querySelectorAll('script, style, noscript, iframe, head').forEach(el => el.remove());
    
    console.log(`[DEBUG parseLatestChapterFromSite] For ${item.url}, body.innerHTML for generic search (direct HTML, first 2000 chars): ${doc.body ? doc.body.innerHTML.substring(0,2000) : 'NO_BODY_TAG'}`);
    const bodyText = doc.body ? doc.body.textContent : htmlContent; 
    console.log(`[DEBUG parseLatestChapterFromSite] For ${item.url}, bodyText for generic search (direct HTML, first 500 chars): ${bodyText.substring(0,500)}`);

    const genericChapterRegex = new RegExp(
        '(?:\b(?:Chapter|Ch\.|Ch|Episode|Ep\.|Ep|Capítulo|Capitulo|Cap\.|Cap|ตอนที่|ตอน)\s*\:?\s*)(\d+)(?:\.(\d+))?',
        'gi' 
    );

    let potentialChapters = [];
    let match;
    while ((match = genericChapterRegex.exec(bodyText)) !== null) {
        let chapterNumberString = match[1];
        if (match[2]) { 
            chapterNumberString += "." + match[2];
        }
        const chapterNum = parseFloat(chapterNumberString);
        if (!isNaN(chapterNum)) {
            potentialChapters.push(chapterNum);
        }
    }
    console.log(`[DEBUG parseLatestChapterFromSite] For ${item.url}, potential chapters from generic regex (direct HTML): ${JSON.stringify(potentialChapters)}`);

    if (potentialChapters.length === 0) {
      console.log(`[DEBUG parseLatestChapterFromSite] For ${item.url}, no potential chapters found by generic regex (direct HTML).`);
      return null;
    }

    const uniqueChapters = [...new Set(potentialChapters)].sort((a, b) => b - a);
    console.log(`[DEBUG parseLatestChapterFromSite] For ${item.url}, unique sorted chapters (direct HTML): ${JSON.stringify(uniqueChapters)}`);

    for (const potentialLatest of uniqueChapters) {
      const N = Math.floor(potentialLatest); 

      if (N <= 2) { 
        console.log(`[DEBUG parseLatestChapterFromSite] For ${item.url}, returning early for N <= 2 (direct HTML): ${potentialLatest}`);
        return potentialLatest;
      }

      const precedingFound = uniqueChapters.some(ch => Math.floor(ch) === N - 1 || Math.floor(ch) === N - 2);
      
      if (precedingFound) {
        console.log(`[DEBUG parseLatestChapterFromSite] For ${item.url}, heuristic pass for ${potentialLatest} (direct HTML)`);
        return potentialLatest;
      }
    }

    if (uniqueChapters.length > 0) {
        console.log(`[DEBUG parseLatestChapterFromSite] For ${item.url}, returning largest unique chapter (heuristic failed, direct HTML): ${uniqueChapters[0]}`);
        return uniqueChapters[0];
    }

  } catch (e) {
    console.error(`[DEBUG parseLatestChapterFromSite] For ${item.url}, generic parsing error (direct HTML): ${e.message}`);
  }

  return null; 
}

async function getChapterFromHistory(seriesUrl, seriesTitle) {
    if (typeof browser === "undefined" || typeof browser.history === "undefined") {
        return null;
    }

    let highestChapterFromHistory = null;
    try {
        const urlObj = new URL(seriesUrl);
        const baseDomain = urlObj.hostname;
        
        let searchText = seriesTitle || baseDomain;

        if (baseDomain.includes("bato.to")) {
            searchText = seriesTitle ? seriesTitle.split(' ').slice(0, 3).join(' ') : baseDomain;
        } else {
            // Non-Bato.to sites
        }

        const historyItems = await browser.history.search({
            text: searchText, 
            maxResults: 1000, 
            startTime: 0 
        });

        const chapterRegex = /(?:chapter|ch|ep|episode|capitulo|cap|ตอนที่|ตอน)[\s\-\/_]*(\d+(\.\d+)?)/gi;
        let potentialChapters = [];

        for (const hItem of historyItems) {
            const itemTitleLower = seriesTitle.toLowerCase();
            const hItemTitleLower = (hItem.title || '').toLowerCase();

            const seriesTitleSubstr = itemTitleLower.substring(0, Math.min(itemTitleLower.length, 10));
            const domainMainPart = baseDomain.split('.')[0].toLowerCase();

            if (!hItemTitleLower.includes(seriesTitleSubstr) && 
                !hItemTitleLower.includes(domainMainPart)) {
                continue;
            }
            
            const textsToParse = [];
            if (hItem.title) {
                textsToParse.push(hItem.title);
            }

            if (hItem.url && !baseDomain.includes("bato.to")) {
                textsToParse.push(hItem.url);
            }
            
            if (textsToParse.length === 0) {
                continue;
            }

            for (const currentText of textsToParse) {
                chapterRegex.lastIndex = 0; 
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
        } else {
            // No chapters found in history
        }

    } catch (e) {
        // Error searching history
    }
    return highestChapterFromHistory;
}

async function checkAllManhwa() {
  let manhwaList = await getManhwaList();
  let updatesFound = 0;
  let errorsEncountered = 0;
  let newChapterDetails = []; 

  try {
    await browser.storage.local.set({ newChapterUpdates: [] });
  } catch (e) {
    console.error("[DEBUG checkAllManhwa] Error clearing newChapterUpdates:", e.message);
  }

  for (let i = 0; i < manhwaList.length; i++) {
    const item = manhwaList[i];
    console.log(`[DEBUG checkAllManhwa] Processing item: ${item.title} (${item.url})`);
    let latestChapterOnSite = null;

    try {
        const chapterFromHistory = await getChapterFromHistory(item.url, item.title);
        if (chapterFromHistory !== null && chapterFromHistory > item.lastReadChapter) {
            manhwaList[i].lastReadChapter = chapterFromHistory; 
        }
    } catch (e) {
        console.error(`[DEBUG checkAllManhwa] Error checking history for ${item.title}:`, e.message);
    }
    
    let effectiveLastReadChapter = manhwaList[i].lastReadChapter; 

    if (item.url.includes("omegascans.org")) {
        console.log(`[DEBUG checkAllManhwa] Using OMEGASCANS API for ${item.title}`);
        latestChapterOnSite = await parseLatestChapterFromOmegaScansAPI(item);
    } else {
        // Default to direct HTML fetch and parse first
        console.log(`[DEBUG checkAllManhwa] Attempting direct HTML FETCH for ${item.title}`);
        const htmlContent = await fetchHtml(item.url);
        console.log(`[DEBUG checkAllManhwa] For ${item.title}, fetchHtml returned: ${htmlContent ? 'HTML_CONTENT_RECEIVED' : 'NULL'}`);
        
        if (htmlContent) {
            latestChapterOnSite = await parseLatestChapterFromSite(htmlContent, item);
            console.log(`[DEBUG checkAllManhwa] Direct parse for ${item.title} resulted in: ${latestChapterOnSite}`);
        }

        // If direct fetch failed OR direct parse failed, try tab parsing as a fallback
        if (!htmlContent || latestChapterOnSite === null) {
            console.log(`[DEBUG checkAllManhwa] Direct fetch/parse failed or incomplete for ${item.title}. Falling back to TAB PARSING.`);
            try {
                latestChapterOnSite = await parseChapterInNewTab(item);
                console.log(`[DEBUG checkAllManhwa] Tab parsing for ${item.title} (fallback) resulted in: ${latestChapterOnSite}`);
            } catch (e) {
                console.error(`[DEBUG checkAllManhwa] Error during fallback tab parsing for ${item.title}: ${e.message}`);
                errorsEncountered++; // Increment error if fallback also fails critically
            }
        }
    }

    if (latestChapterOnSite !== null) {
      if (latestChapterOnSite > effectiveLastReadChapter) {
        updatesFound++;
        newChapterDetails.push({
          id: item.id,
          title: item.title,
          url: item.url,
          lastReadChapter: effectiveLastReadChapter, 
          latestChapterOnSite: latestChapterOnSite,
          bookmarkFolderId: item.bookmarkFolderId,
          bookmarkFolderName: item.bookmarkFolderName
        });
      }
    } else {
      console.warn(`[DEBUG checkAllManhwa] No latest chapter found on site for ${item.title}`);
      // Not necessarily an error if parsing just couldn't find it, but good to note.
      // errorsEncountered++; // Decide if this should be an error
    }
  }

  await saveManhwaList(manhwaList); 

  let overallStatusMessage = "";
  if (updatesFound > 0) {
    try {
      await browser.storage.local.set({ newChapterUpdates: newChapterDetails });
      overallStatusMessage = `${updatesFound} series have new chapters!`;
    } catch (e) {
      overallStatusMessage = `Found ${updatesFound} updates, but error storing details.`;
      errorsEncountered++; 
    }
  } else if (errorsEncountered > 0) {
    overallStatusMessage = `Finished. No new chapters. ${errorsEncountered} error(s) during check.`;
  } else {
    overallStatusMessage = "No new chapters found for any series.";
  }
  
  return { status: overallStatusMessage, updates: updatesFound, error: errorsEncountered > 0 };
}

browser.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.command === "closeSelf" && request.tabId) {
    console.log(`[DEBUG background] Received closeSelf command for tabId: ${request.tabId}`);
    browser.tabs.remove(request.tabId).then(() => {
      console.log(`[DEBUG background] Tab ${request.tabId} closed successfully.`);
    }).catch(err => {
      console.error(`[DEBUG background] Error closing tab ${request.tabId}:`, err.message);
    });
    return false; 
  }

  if (request.command === "checkManhwa") {
    checkAllManhwa().then(responseDetails => {
      sendResponse(responseDetails);
    }).catch(error => {
      console.error("[DEBUG checkAllManhwa] Uncaught error in checkManhwa chain:", error.message, error.stack);
      sendResponse({ status: "Error: " + error.message, error: true, updates: 0 });
    });
    return true; 
  }

  // Listener for messages from content scripts or other parts of the extension
  if (request.command === "closeSelf" && request.tabId) {
    console.log(`[DEBUG background] Received closeSelf command for tabId: ${request.tabId}`);
    browser.tabs.remove(request.tabId).then(() => {
      console.log(`[DEBUG background] Tab ${request.tabId} closed successfully.`);
    }).catch(err => {
      console.error(`[DEBUG background] Error closing tab ${request.tabId}:`, err.message);
    });
    // No response needed for this command
    return false; 
  }
  
  // IMPORTANT: If you have other message handlers in your background script,
  // you might need to merge this logic into your existing onMessage listener
  // and ensure you return true/false appropriately for asynchronous responses
  // for THOSE OTHER commands. For 'closeSelf', returning false or nothing is fine.

  // Example: If you had another async command:
  // if (request.command === "someOtherAsyncCommand") {
  //   doSomethingAsync().then(sendResponse);
  //   return true; // Keep channel open
  // }
}); 