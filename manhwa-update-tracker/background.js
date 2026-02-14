const DEFAULT_MANHWA_LIST = [];
// Determine environment once
const IS_PC_ENVIRONMENT = typeof browser !== "undefined" && typeof browser.history !== "undefined" && typeof browser.history.search === 'function';

// Maximum reasonable chapter number (anything higher is likely a timestamp or error)
const MAX_REASONABLE_CHAPTER = 5000;

// Function to validate and fix lastReadChapter values that look like timestamps
function validateLastReadChapter(lastReadChapter) {
  if (typeof lastReadChapter !== 'number' || isNaN(lastReadChapter)) {
    return 0;
  }
  
  // Check if the value looks like a Unix timestamp (in seconds or milliseconds)
  // Timestamps in seconds are typically >= 1000000000 (year 2001)
  // Timestamps in milliseconds are typically >= 1000000000000 (year 2001)
  // If it's >= MAX_REASONABLE_CHAPTER and looks like a timestamp, reset it
  if (lastReadChapter >= MAX_REASONABLE_CHAPTER) {
    // Check if it's a timestamp: if dividing by current time gives a reasonable ratio
    const now = Date.now(); // milliseconds
    const nowSeconds = Math.floor(now / 1000);
    
    // If it's close to a timestamp (within 50 years), it's likely a timestamp
    if ((lastReadChapter >= 1000000000 && lastReadChapter <= nowSeconds + 1576800000) || // seconds timestamp, up to 50 years from now
        (lastReadChapter >= 1000000000000 && lastReadChapter <= now + 1576800000000)) {  // milliseconds timestamp, up to 50 years from now
      console.warn(`[BACKGROUND] Detected timestamp-like value ${lastReadChapter} in lastReadChapter. Resetting to 0.`);
      return 0;
    }
  }
  
  // Ensure non-negative
  return Math.max(0, lastReadChapter);
}

// Function to validate and clean an entire manhwa list
function validateManhwaList(manhwaList) {
  if (!Array.isArray(manhwaList)) {
    return [];
  }
  
  let fixedCount = 0;
  const cleanedList = manhwaList.map(item => {
    const originalLastRead = item.lastReadChapter;
    const fixedLastRead = validateLastReadChapter(originalLastRead);
    
    if (originalLastRead !== fixedLastRead) {
      fixedCount++;
      console.warn(`[BACKGROUND] Fixed lastReadChapter for "${item.title || item.id}": ${originalLastRead} -> ${fixedLastRead}`);
    }
    
    return {
      ...item,
      lastReadChapter: fixedLastRead
    };
  });
  
  if (fixedCount > 0) {
    console.log(`[BACKGROUND] Validated manhwa list: fixed ${fixedCount} series with invalid lastReadChapter values.`);
  }
  
  return cleanedList;
}

async function getManhwaList() {
  try {
    let data = await browser.storage.local.get("manhwaList");
    if (browser.runtime.lastError) {
      throw browser.runtime.lastError; 
    }
    
    if (data && data.manhwaList) {
      // Validate and clean the list before returning
      const validatedList = validateManhwaList(data.manhwaList);
      
      // If any fixes were made, save the cleaned list back
      if (validatedList.length === data.manhwaList.length) {
        // Only save if we actually made changes (simple check: compare JSON stringified lengths)
        // More accurately, check if any lastReadChapter changed
        let needsSave = false;
        for (let i = 0; i < validatedList.length; i++) {
          if (validatedList[i].lastReadChapter !== data.manhwaList[i].lastReadChapter) {
            needsSave = true;
            break;
          }
        }
        if (needsSave) {
          await saveManhwaList(validatedList);
        }
      }
      return validatedList;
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
    // Validate and clean the list before saving
    const validatedList = validateManhwaList(list);
    await browser.storage.local.set({ manhwaList: validatedList });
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

// Helper function to fetch JSON data with custom timeout
async function fetchJsonWithTimeout(url, timeoutMs = 15000) {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs); 
    const response = await fetch(url, { 
        signal: controller.signal,
        headers: { 
            'Accept': 'application/json',
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
        } 
    });
    clearTimeout(timeoutId);
    console.log(`[FETCH DEBUG] ${url} - Status: ${response.status}, Headers:`, Object.fromEntries(response.headers.entries()));
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status} for ${url}`);
    }
    const jsonData = await response.json();
    console.log(`[FETCH DEBUG] ${url} - Response:`, jsonData);
    return jsonData;
  } catch (error) {
    console.log(`[FETCH DEBUG] ${url} - Error:`, error.message);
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

// Helper function to parse latest chapter from Omega Scans API with infinite retries
async function parseLatestChapterFromOmegaScansAPI(item, maxRetries = 20) {
    const seriesSlug = getOmegaScansSeriesSlug(item.url);
    if (!seriesSlug) {
        console.log(`[OMEGA DEBUG] Could not extract series slug from URL: ${item.url}`);
        return null;
    }

    console.log(`[OMEGA DEBUG] Starting infinite retry API for series: ${seriesSlug}`);

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        const startTime = performance.now();
        
        try {
            console.log(`[OMEGA DEBUG] 🚀 Attempt ${attempt}/${maxRetries} for ${seriesSlug}`);
            
            // Retry series data fetch
            const seriesDetailsUrl = `https://api.omegascans.org/series/${seriesSlug}`;
            const seriesData = await fetchJsonWithTimeout(seriesDetailsUrl, 15000); // Longer timeout
            
            if (!seriesData || !seriesData.id) {
                console.log(`[OMEGA DEBUG] Attempt ${attempt} - No series data for ${seriesSlug}, retrying...`);
                await new Promise(resolve => setTimeout(resolve, 2000 * attempt)); // Exponential backoff
                continue;
            }
            
            console.log(`[OMEGA DEBUG] Attempt ${attempt} - Series data retrieved for ${seriesSlug}, ID: ${seriesData.id}`);
            
            // Retry chapters fetch
            const chaptersApiUrl = `https://api.omegascans.org/chapter/query?page=1&perPage=5&series_id=${seriesData.id}`;
            const chaptersResponse = await fetchJsonWithTimeout(chaptersApiUrl, 15000); // Longer timeout

            if (!chaptersResponse || !chaptersResponse.data || !Array.isArray(chaptersResponse.data) || chaptersResponse.data.length === 0) {
                console.log(`[OMEGA DEBUG] Attempt ${attempt} - No chapters data for series ID: ${seriesData.id}, retrying...`);
                await new Promise(resolve => setTimeout(resolve, 2000 * attempt)); // Exponential backoff
                continue;
            }

            console.log(`[OMEGA DEBUG] Attempt ${attempt} - Found ${chaptersResponse.data.length} chapters for ${seriesSlug}`);

            // Iterate through fetched chapters to find the latest non-premium one
            for (const chapterEntry of chaptersResponse.data) {
                const isPremium = chapterEntry.price !== undefined && chapterEntry.price > 0;

                if (!isPremium && chapterEntry.chapter_name && typeof chapterEntry.chapter_name === 'string') {
                    const nameMatch = chapterEntry.chapter_name.match(/Chapter\s*(\d+(\.\d+)?)/i);
                    if (nameMatch && nameMatch[1]) {
                        const numFromName = parseFloat(nameMatch[1]);
                        if (!isNaN(numFromName)) {
                            const duration = performance.now() - startTime;
                            console.log(`[OMEGA DEBUG] ✅ SUCCESS! Chapter ${numFromName} for ${seriesSlug} on attempt ${attempt} in ${duration.toFixed(0)}ms`);
                            return numFromName; 
                        }
                    }
                }
            }
            
            console.log(`[OMEGA DEBUG] Attempt ${attempt} - No non-premium chapters found for ${seriesSlug}, retrying...`);
            await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
            
        } catch (error) {
            const duration = performance.now() - startTime;
            console.log(`[OMEGA DEBUG] Attempt ${attempt} error for ${seriesSlug} in ${duration.toFixed(0)}ms: ${error.message}`);
            if (attempt < maxRetries) {
                await new Promise(resolve => setTimeout(resolve, 2000 * attempt)); // Exponential backoff
            }
        }
    }
    
    console.log(`[OMEGA DEBUG] ❌ FAILED to get chapter for ${seriesSlug} after ${maxRetries} attempts`);
    return null;
}

// Batch process all Omega Scans series at once
async function batchProcessOmegaScans(omegaItems) {
    console.log(`[OMEGA BATCH] 🔥 Starting batch processing for ${omegaItems.length} Omega Scans series`);
    
    const results = new Map();
    const promises = omegaItems.map(async (item) => {
        const chapter = await parseLatestChapterFromOmegaScansAPI(item);
        results.set(item.url, chapter);
        return { item, chapter };
    });
    
    // Wait for all API calls to complete
    await Promise.all(promises);
    
    console.log(`[OMEGA BATCH] ✅ Batch processing complete for ${omegaItems.length} series`);
    return results;
}

// New function to parse chapter by opening the URL in a new, inactive tab
async function parseChapterInNewTab(item) {
  console.log(`[DEBUG parseChapterInNewTab] Called for ${item.url}`);
  return new Promise(async (resolve, reject) => {
    let tempTabId = null;
    const onTabUpdatedListener = (tabId, changeInfo, tab) => {
      if (tabId === tempTabId && changeInfo.status === 'complete') {
        console.log(`[DEBUG parseChapterInNewTab] Tab ${tabId} loaded complete for ${item.url}. Sending message to content script.`);
        
        // Determine selector - provide default for Omega Scans if missing or if it's "body"
        let selector = item.siteConfig?.latestChapterSelector;
        if (item.url.includes("omegascans.org") && (!selector || selector.trim() === "" || selector.trim() === "body")) {
          selector = "a[href*='/chapter-']:not([href*='comment']):not([href*='page'])"; // Omega Scans chapter links only
          console.log(`[DEBUG parseChapterInNewTab] Using default Omega Scans selector: ${selector} (was: "${item.siteConfig?.latestChapterSelector}")`);
        }
        console.log(`[DEBUG parseChapterInNewTab] Sending selector: "${selector}" for ${item.url}`);
        
        browser.tabs.sendMessage(tabId, {
          command: "parseManhwaPageInTab",
          selector: selector, // Send configured or default selector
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
  
  // OmegaScans is handled by batch processing - this should not be called for Omega sites
  if (item.url.includes("omegascans.org")) {
    console.log(`[DEBUG] OmegaScans URL ${item.url} should be handled by batch processing, not here`);
    return null; 
  }

  if (!htmlContent) { 
    console.log(`[DEBUG] parseLatestChapterFromSite: htmlContent is null for ${item.url}. This is expected if it's a tab-parse site and called directly by checkAllManhwa initially.`);
    return null;
  }

  const { latestChapterSelector } = item.siteConfig;
  const generalChapterNumberRegex = /(\d+(\.\d+)?)/; // General regex for chapter numbers
  const keywordChapterRegex = /(?:chapter|ch\.?|episode|ep\.?|capitulo|cap\.?|ตอนที่|ตอน)[\s\-\/_]*(\d+(?:\.\d+)?)/i; // More specific

  // TOONILY SPECIFIC LOGIC ATTEMPT
  if (item.url.includes("toonily.me") || item.url.includes("toonily.com")) {
    console.log(`[DEBUG parseLatestChapterFromSite] Toonily site detected: ${item.url}. Attempting Toonily-specific parsing.`);
    
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(htmlContent, "text/html");
      
      // Remove all script and style tags to avoid JavaScript interference
      const scripts = doc.querySelectorAll('script, style, noscript, head');
      scripts.forEach(script => script.remove());
      
      let highestChapterFromToonily = -1;
      
      // Strategy 1: Look for chapter count in metadata (most reliable)
      try {
        const chapterCountElements = doc.querySelectorAll('p strong');
        for (const element of chapterCountElements) {
          if (element.textContent && element.textContent.includes('Chapters:')) {
            const nextElement = element.nextElementSibling;
            if (nextElement && nextElement.tagName === 'SPAN') {
              const chapterCount = parseFloat(nextElement.textContent.trim());
              if (!isNaN(chapterCount) && chapterCount > 0) {
                highestChapterFromToonily = chapterCount;
                console.log(`[DEBUG parseLatestChapterFromSite] Toonily Strategy 1 (chapter count): Found ${highestChapterFromToonily} chapters`);
                break;
              }
            }
          }
        }
      } catch (e) {
        console.log(`[DEBUG parseLatestChapterFromSite] Toonily Strategy 1 error: ${e.message}`);
      }
      
      // Strategy 2: Parse chapter list if Strategy 1 failed
      if (highestChapterFromToonily === -1) {
        const toonilySelectors = [
          'ul.chapter-list li a',
          '.chapter-list li a',
          '.chapter-title',
          'li[id^="c-"] a',
          '.wp-manga-chapter a'
        ];
        
        for (const selector of toonilySelectors) {
          try {
            const elements = doc.querySelectorAll(selector);
            if (elements.length > 0) {
              console.log(`[DEBUG parseLatestChapterFromSite] Toonily selector '${selector}' found ${elements.length} elements.`);
              
              elements.forEach(element => {
                const text = (element.textContent || element.title || element.href || '').trim();
                const chapterMatch = text.match(/chapter[^\d]*(\d+(\.\d+)?)/i);
                if (chapterMatch && chapterMatch[1]) {
                  const num = parseFloat(chapterMatch[1]);
                  if (!isNaN(num) && num > 0 && num <= 2000 && num > highestChapterFromToonily) {
                    highestChapterFromToonily = num;
                  }
                }
              });
              
              if (highestChapterFromToonily !== -1) {
                console.log(`[DEBUG parseLatestChapterFromSite] Toonily Strategy 2 selector '${selector}' found highest chapter: ${highestChapterFromToonily}`);
                break;
              }
            }
          } catch (e) {
            console.log(`[DEBUG parseLatestChapterFromSite] Toonily selector '${selector}' error: ${e.message}`);
          }
        }
      }
      
      if (highestChapterFromToonily !== -1) {
        console.log(`[DEBUG parseLatestChapterFromSite] Toonily-specific parsing successful: ${highestChapterFromToonily}`);
        return highestChapterFromToonily;
      }
      
      console.log(`[DEBUG parseLatestChapterFromSite] Toonily specific selectors failed, falling back to general parsing.`);
    } catch (e) {
      console.error(`[DEBUG parseLatestChapterFromSite] Toonily parsing error: ${e.message}`);
    }
  }

  // BATO.TO / MTO.TO SPECIFIC LOGIC ATTEMPT
  if (item.url.includes("bato.to/") || item.url.includes("mto.to/")) {
    console.log(`[DEBUG parseLatestChapterFromSite] Bato.to/mto.to site detected: ${item.url}. Attempting Bato-specific parsing.`);
    let highestChapterFromBatoPath = -1;
    let successfulBatoStrategy = "";

    try {
        const parser = new DOMParser();
        const doc = parser.parseFromString(htmlContent, "text/html");

        // Strategy 1: Links with "/chapter/" in href
        let strategy1Elements = Array.from(doc.querySelectorAll('a[href*="/chapter/"]'));
        if (strategy1Elements.length > 0) {
            console.log(`[DEBUG parseLatestChapterFromSite] Bato Strategy 1 (a[href*="/chapter/"]): Found ${strategy1Elements.length} elements for ${item.url}.`);
            strategy1Elements.forEach(element => {
                const textContent = element.textContent.trim();
                let num = -1;
                const keywordMatch = textContent.match(keywordChapterRegex);
                if (keywordMatch && keywordMatch[1]) {
                    num = parseFloat(keywordMatch[1]);
                } else {
                    const generalMatch = textContent.match(generalChapterNumberRegex);
                    if (generalMatch && generalMatch[1]) {
                        num = parseFloat(generalMatch[1]);
                    }
                }
                if (!isNaN(num) && num > highestChapterFromBatoPath) {
                    highestChapterFromBatoPath = num;
                    successfulBatoStrategy = 'a[href*="/chapter/"] with keyword/general number match';
                }
            });
        } else {
            console.log(`[DEBUG parseLatestChapterFromSite] Bato Strategy 1 (a[href*="/chapter/"]): No elements found for ${item.url}.`);
        }

        // Strategy 2: All 'a' tags, but strict keyword match, only if Strategy 1 failed to find a chapter
        if (highestChapterFromBatoPath === -1) {
            console.log(`[DEBUG parseLatestChapterFromSite] Bato Strategy 1 failed to find a chapter for ${item.url}. Attempting Bato Strategy 2 (all 'a' tags with strict keyword match).`);
            let strategy2Elements = Array.from(doc.querySelectorAll('a'));
            if (strategy2Elements.length > 0) {
                 console.log(`[DEBUG parseLatestChapterFromSite] Bato Strategy 2 (all 'a' tags): Found ${strategy2Elements.length} elements for ${item.url}.`);
                strategy2Elements.forEach(element => {
                    const textContent = element.textContent.trim();
                    let num = -1;
                    const keywordMatch = textContent.match(keywordChapterRegex);
                    if (keywordMatch && keywordMatch[1]) {
                        num = parseFloat(keywordMatch[1]);
                    }
                    // No general number match fallback here for stricter parsing
                    if (!isNaN(num) && num > highestChapterFromBatoPath) {
                        highestChapterFromBatoPath = num;
                        successfulBatoStrategy = 'all "a" tags with strict keyword match';
                    }
                });
            } else {
                console.log(`[DEBUG parseLatestChapterFromSite] Bato Strategy 2 (all 'a' tags): No 'a' elements found at all for ${item.url}.`);
            }
        }
      
        if (highestChapterFromBatoPath !== -1) {
            console.log(`[DEBUG parseLatestChapterFromSite] For ${item.url}, (Bato.to Specific Path using strategy: "${successfulBatoStrategy}") found: ${highestChapterFromBatoPath}.`);
            return highestChapterFromBatoPath;
        } else {
            console.log(`[DEBUG parseLatestChapterFromSite] For ${item.url}, (Bato.to Specific Path) both strategies failed. Will proceed to other methods.`);
        }
    } catch (e) {
        console.error(`[DEBUG parseLatestChapterFromSite] For ${item.url}, (Bato.to Specific Path) error: ${e.message}`);
    }
    // If Bato-specific path fails to return, it will fall through.
  }

  // Priority path for Madara-like themes (e.g., webtoonscan)
  if (latestChapterSelector && latestChapterSelector.includes('li.wp-manga-chapter a')) {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(htmlContent, "text/html");
      const madaraChapterElements = doc.querySelectorAll('li.wp-manga-chapter a');
      let highestChapterFromMadaraPath = -1;

      if (madaraChapterElements.length > 0) {
        madaraChapterElements.forEach(element => {
          const textContent = element.textContent.trim();
          let num = -1;
          const keywordMatch = textContent.match(keywordChapterRegex);
          if (keywordMatch && keywordMatch[1]) {
            num = parseFloat(keywordMatch[1]);
          } else {
            // Fallback to general number match if specific keyword pattern not found in link text
            const generalMatch = textContent.match(generalChapterNumberRegex);
            if (generalMatch && generalMatch[1]) {
              num = parseFloat(generalMatch[1]);
            }
          }

          if (!isNaN(num) && num > highestChapterFromMadaraPath) {
            highestChapterFromMadaraPath = num;
          }
        });

        if (highestChapterFromMadaraPath !== -1) {
          console.log(`[DEBUG parseLatestChapterFromSite] For ${item.url}, (Madara Priority Path) CSS selector found: ${highestChapterFromMadaraPath}.`);
          return highestChapterFromMadaraPath;
        }
      }
    } catch (e) {
      console.error(`[DEBUG parseLatestChapterFromSite] For ${item.url}, (Madara Priority Path) error: ${e.message}`);
    }
  }

  // Original broader selector logic (if Madara path failed or wasn't applicable)
  if (latestChapterSelector && latestChapterSelector.trim() !== "") {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(htmlContent, "text/html");
      // Query all elements matching the full selector string
      const chapterElements = doc.querySelectorAll(latestChapterSelector); 
      
      let highestChapterFromSelector = -1;
      let elementSourceForHighestChapter = ""; 

      if (chapterElements.length > 0) {
        chapterElements.forEach(element => {
            let num = -1;
            const textContent = element.textContent.trim();
            
            // Skip script tags, style tags, and other non-content elements entirely
            if (element.tagName === 'SCRIPT' || 
                element.tagName === 'STYLE' || 
                element.tagName === 'NOSCRIPT' ||
                element.tagName === 'HEAD' ||
                element.hasAttribute('data-id') ||
                element.hasAttribute('data-slug')) {
                return; // Skip this element entirely
            }
            
            // Try specific keyword match first within the broader selection's text
            const keywordMatch = textContent.match(keywordChapterRegex);
            if (keywordMatch && keywordMatch[1]) {
                num = parseFloat(keywordMatch[1]);
            } else {
                // Much more restrictive fallback: avoid any code-like content
                if (!textContent.includes('var ') && 
                    !textContent.includes('let ') && 
                    !textContent.includes('const ') && 
                    !textContent.includes('bookId') && 
                    !textContent.includes('bookSlug') && 
                    !textContent.includes('function') && 
                    !textContent.includes('window.') && 
                    !textContent.includes('document.') && 
                    !textContent.includes('addEventListener') && 
                    !textContent.includes('{') && 
                    !textContent.includes('}') && 
                    !textContent.includes('=') && 
                    !textContent.includes(';') &&
                    !textContent.includes('class') &&
                    !textContent.includes('#') &&
                    !textContent.includes('px') &&
                    !textContent.includes('http') &&
                    !textContent.includes('script') &&
                    !textContent.includes('style') &&
                    textContent.length < 50 && // Reasonable text length for chapter info
                    textContent.length > 0) { // Must have some content
                    
                    const generalMatch = textContent.match(generalChapterNumberRegex);
                    if (generalMatch && generalMatch[1]) {
                        const potentialNum = parseFloat(generalMatch[1]);
                        // Additional validation: reasonable chapter number range
                        if (potentialNum > 0 && potentialNum <= 2000) {
                            num = potentialNum;
                        }
                    }
                }
            }

            if (!isNaN(num) && num > highestChapterFromSelector) {
                highestChapterFromSelector = num;
                elementSourceForHighestChapter = textContent; 
            }
        });

        if (highestChapterFromSelector !== -1) {
            console.log(`[DEBUG parseLatestChapterFromSite] For ${item.url}, (General Selector Path) CSS selector found: ${highestChapterFromSelector}. Extracted from text: "${elementSourceForHighestChapter.substring(0, 100)}"`);
            return highestChapterFromSelector; 
        }
      }
    } catch (e) {
      console.error(`[DEBUG parseLatestChapterFromSite] For ${item.url}, (General Selector Path) CSS selector error: ${e.message}`);
    }
  }

  // Fallback: Generic regex parsing on the whole body text if CSS selectors fail
  // This is the original fallback logic using a broad regex on body text
  console.log(`[DEBUG parseLatestChapterFromSite] For ${item.url}, falling back to generic body text regex parsing (direct HTML).`);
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

// New function to attempt fetching chapters for mangaforfree.com via AJAX
async function fetchChaptersViaMangaForFreeAjax(item) {
  console.log(`[DEBUG fetchChaptersViaMangaForFreeAjax] Attempting AJAX chapter fetch for ${item.title}`);
  try {
    // 1. Fetch the main manga page to get the post ID
    const mainPageHtml = await fetchHtml(item.url);
    if (!mainPageHtml) {
      console.log(`[DEBUG fetchChaptersViaMangaForFreeAjax] Failed to fetch main page HTML for ${item.url}`);
      return null;
    }

    // 2. Parse the main page HTML to find the post_id from data-id attribute
    const postIdMatch = mainPageHtml.match(/id="manga-chapters-holder"[^>]*data-id="(\d+)"/);
    const postId = postIdMatch ? postIdMatch[1] : null;

    if (!postId) {
      console.log(`[DEBUG fetchChaptersViaMangaForFreeAjax] Could not find post_id (data-id) on ${item.url}`);
      return null;
    }
    console.log(`[DEBUG fetchChaptersViaMangaForFreeAjax] Found post_id: ${postId} for ${item.url}`);

    // 3. Prepare data for the AJAX request
    const formData = new FormData();
    formData.append('action', 'manga_get_chapters');
    formData.append('manga', postId); // Corrected parameter name from 'post' to 'manga'

    // 4. Make the AJAX request to load chapters
    const ajaxUrl = new URL('/wp-admin/admin-ajax.php', item.url).href; // Assumes same domain
    const response = await fetch(ajaxUrl, {
      method: 'POST',
      body: formData,
    });

    if (!response.ok) {
      console.log(`[DEBUG fetchChaptersViaMangaForFreeAjax] AJAX request failed for ${item.url} - Status: ${response.status}`);
      return null;
    }

    const chaptersHtml = await response.text();
    if (!chaptersHtml) {
      console.log(`[DEBUG fetchChaptersViaMangaForFreeAjax] AJAX response contained no HTML for ${item.url}`);
      return null;
    }

    // 5. Parse the returned HTML snippet (which contains the chapter list)
    const parser = new DOMParser();
    const doc = parser.parseFromString(chaptersHtml, "text/html");
    // Query directly on the parsed document/fragment.
    // The response is a list of LIs inside a UL, potentially wrapped in other divs.
    const chapterElements = doc.querySelectorAll('ul.version-chap li.wp-manga-chapter a'); 
    
    if (chapterElements.length === 0) {
      // Fallback selector if the primary one fails (e.g. if the UL itself is the root of the fragment)
      const fallbackElements = doc.querySelectorAll('li.wp-manga-chapter a');
      if (fallbackElements.length > 0) {
         console.log(`[DEBUG fetchChaptersViaMangaForFreeAjax] Using fallback selector for chapter elements for ${item.url}`);
         chapterElements = fallbackElements; 
      } else {
        console.log(`[DEBUG fetchChaptersViaMangaForFreeAjax] No chapter elements found in AJAX response (main and fallback selectors) for ${item.url}`);
        console.log("[DEBUG fetchChaptersViaMangaForFreeAjax] AJAX Response HTML (first 500 chars):", chaptersHtml.substring(0,500));
        return null;
      }
    }

    let highestChapter = -1;
    const keywordChapterRegex = /(?:chapter|ch\.?|episode|ep\.?|capitulo|cap\.?|ตอนที่|ตอน)[\s\-\/_]*(\d+(?:\.\d+)?)/i;
    const generalChapterNumberRegex = /(\d+(?:\.\d+)?)/;

    chapterElements.forEach(element => {
      const textContent = element.textContent.trim();
      let num = -1;
      const keywordMatch = textContent.match(keywordChapterRegex);
      if (keywordMatch && keywordMatch[1]) {
        num = parseFloat(keywordMatch[1]);
        } else {
        const generalMatch = textContent.match(generalChapterNumberRegex);
        if (generalMatch && generalMatch[1]) {
          num = parseFloat(generalMatch[1]);
        }
      }
      if (!isNaN(num) && num > highestChapter) {
        highestChapter = num;
      }
    });

    if (highestChapter !== -1) {
      console.log(`[DEBUG fetchChaptersViaMangaForFreeAjax] Successfully extracted highest chapter: ${highestChapter} for ${item.title}`);
      return highestChapter;
    }
    console.log(`[DEBUG fetchChaptersViaMangaForFreeAjax] Could not extract a chapter number from AJAX response for ${item.title}`);
    return null;

  } catch (error) {
    console.error(`[DEBUG fetchChaptersViaMangaForFreeAjax] Error during AJAX chapter fetch for ${item.title}:`, error);
    return null;
  }
}

// SHARED private helper function for chapter parsing from a list of history items
function _parseChapterFromHistoryItems(historyItems, seriesUrl, debugPrefix = "HISTORY", seriesTitle = "") {
  let latestReadChapter = 0;
  if (!historyItems || historyItems.length === 0) {
    return latestReadChapter;
  }

  const chapterNumberRegex = /(?:chapter|ch\.?|episode|ep\.?|capitulo|cap\.?|ตอนที่|ตอน|chap|章|화|ตอนที่|ตอน)[\s\-\/_:]*(\d+(?:\.\d+)?)/i;
  const urlChapterRegex = /[\/\-_](\d+(?:\.\d+)?)(?:[\/\-_#?].*)?$/i;

  // Sort items if they have a timestamp; standard browser history items from search might not.
  // Custom history items do have a .timestamp property.
  const sortableItems = [...historyItems]; // Clone to avoid mutating original if it came from elsewhere
  if (sortableItems[0] && typeof sortableItems[0].timestamp === 'number') {
      sortableItems.sort((a,b) => b.timestamp - a.timestamp); 
  }
  // If no timestamps, process in the order received (browser.history.search often returns recent first anyway)

  // For Bato.to/Mto.to, check if the item's title significantly matches the provided seriesTitle
  // This is an additional filter specific to Bato/Mto broader history search results
  const isBatoOrMto = seriesUrl.includes("bato.to") || seriesUrl.includes("mto.to");

  for (const item of sortableItems) { // item is from a history source
    let chapterNumber = 0;
    let parsedFrom = "";

    // If it's Bato/Mto and a seriesTitle was provided for context, 
    // ensure the history item title is a close match to the series title before proceeding.
    if (isBatoOrMto && seriesTitle && item.title) {
      // Normalize titles for comparison: lowercase and remove common non-alphanumeric characters
      const normalize = (str) => str.toLowerCase().replace(/[^a-z0-9\s]/gi, '').replace(/\s+/g, ' ').trim();
      const normalizedItemTitle = normalize(item.title);
      const normalizedSeriesTitle = normalize(seriesTitle);
      
      // Check if the item title starts with a significant portion of the series title
      // (e.g., at least the first 3 words or 15 characters, whichever is shorter and relevant)
      const seriesTitleWords = normalizedSeriesTitle.split(' ');
      const comparisonLength = Math.min(15, normalizedSeriesTitle.length);
      const significantSeriesTitleStart = normalizedSeriesTitle.substring(0, comparisonLength);
      
      // A simple startsWith check might be too strict. Let's check for inclusion of key parts.
      // More robust: check if item title contains a good chunk of series title.
      // For now, let's ensure the item title *contains* the significant start of the series title.
      if (!normalizedItemTitle.includes(significantSeriesTitleStart)) {
        // console.log(`[${debugPrefix} DEBUG BATO SKIP] History item title "${item.title.substring(0,50)}" does not sufficiently match series "${seriesTitle.substring(0,50)}". Skipping.`);
        continue; // Skip this history item if titles don't align for Bato/Mto
      }
    }

    // Bato.to/Mto.to specific logging for this item if relevant (only for standard history, custom history does its own item logging before this function)
    if (debugPrefix === "HISTORY" && item.url && (item.url.includes('bato.to') || item.url.includes('mto.to'))) {
        console.log(`[${debugPrefix} DEBUG BATO] Processing Bato/Mto history item: URL='${item.url}', Title='${item.title ? item.title.substring(0,100) : 'N/A'}'`);
    }

    // 1. Try parsing from title
    if (item.title) {
      const titleMatch = item.title.match(chapterNumberRegex);
      if (titleMatch && titleMatch[1]) {
        chapterNumber = parseFloat(titleMatch[1]);
        parsedFrom = "title";
      }
    }

    // 2. If not found in title, try parsing from URL
    if (chapterNumber === 0 && item.url) {
        const urlKeywordMatch = item.url.match(chapterNumberRegex);
        if (urlKeywordMatch && urlKeywordMatch[1]) {
            chapterNumber = parseFloat(urlKeywordMatch[1]);
            parsedFrom = "URL with keyword";
        } else {
            // Use only pathname for generic match so we never pick up query-string numbers (e.g. Cloudflare __cf_chl_rt_tk=...-1771025006-...)
            let pathOnly = item.url;
            try {
              const u = new URL(item.url);
              pathOnly = u.pathname.replace(/\/+$/, '') || '/';
            } catch (e) { /* keep full url */ }
            const urlGenericMatch = pathOnly.match(urlChapterRegex);
            if (urlGenericMatch && urlGenericMatch[1]) {
                const potentialChapter = parseFloat(urlGenericMatch[1]);
                const batoSeriesIdPattern = /(?:bato\.to\/series|mto\.to\/title)\/(\d+)/i;
                const historyItemBatoMatch = item.url.match(batoSeriesIdPattern);

                if (historyItemBatoMatch && historyItemBatoMatch[1] === urlGenericMatch[1]) {
                    console.log(`[${debugPrefix} DEBUG] Ignored generic URL match ${potentialChapter} for Bato.to URL ${item.url} as it matches a series ID pattern in the history item URL.`);
                } else if (potentialChapter <= MAX_REASONABLE_CHAPTER && !seriesUrl.endsWith(urlGenericMatch[1]) && !seriesUrl.endsWith(urlGenericMatch[1] + '/')) {
                    chapterNumber = potentialChapter;
                    parsedFrom = "URL generic";
                }
            }
        }
    }

    // Reject timestamp-like values (e.g. Cloudflare tokens that slipped through)
    if (chapterNumber > MAX_REASONABLE_CHAPTER) {
      chapterNumber = 0;
    }

    if (chapterNumber > 0) {
      console.log(`[${debugPrefix} DEBUG] Parsed chapter ${chapterNumber} from history item (${parsedFrom}): URL='${item.url}', Title='${item.title ? item.title.substring(0,50) : 'N/A'}'`);
    }

    if (!isNaN(chapterNumber) && chapterNumber > latestReadChapter) {
      latestReadChapter = chapterNumber;
    }
  }
  return latestReadChapter;
}

// Helper: normalize hostname for comparison (www.site.com and site.com treated as same)
function _normalizeHostname(hostname) {
  if (!hostname) return '';
  return hostname.replace(/^www\./i, '');
}

// Helper: extract path and slug from series URL for broader matching
function _getSeriesPathAndSlug(seriesUrl) {
  try {
    const u = new URL(seriesUrl);
    const path = u.pathname.replace(/\/+$/, '');
    const slug = path.split('/').filter(Boolean).pop() || path;
    return { path, slug };
  } catch (e) {
    return { path: '', slug: '' };
  }
}

// Helper: safe decode for path comparison (handles encoded slugs e.g. webtoonscan)
function _decodePathSafe(path) {
  if (!path) return '';
  try {
    return decodeURIComponent(path);
  } catch (e) {
    return path;
  }
}

// Helper: check if history item URL is related to series (case-insensitive path for Madara/webtoonscan etc.)
// Uses path-prefix matching only so e.g. "but-youre-the-same-age-as-my-daughter" (translated) does not match "but-youre-the-same-age-as-my-daughter-raw".
function _isHistoryItemRelatedToSeries(itemUrl, seriesUrl, seriesPath, seriesSlug, seriesTitle) {
  if (!itemUrl) return false;
  try {
    const itemHost = _normalizeHostname(new URL(itemUrl).hostname);
    const seriesHost = _normalizeHostname(new URL(seriesUrl).hostname);
    if (itemHost !== seriesHost) return false;
    // Use decoded pathnames; compare case-insensitively so different URL casing still matches
    const itemPath = _decodePathSafe(new URL(itemUrl).pathname.replace(/\/+$/, ''));
    const seriesPathDecoded = _decodePathSafe(seriesPath || '');
    const itemPathLower = itemPath.toLowerCase();
    const seriesPathLower = seriesPathDecoded.toLowerCase();
    if (seriesPathLower && seriesPathLower.length > 3) {
      // Strict path match: item path must equal series path or be a direct child (seriesPath/chapter-N), not a substring (e.g. seriesPath-raw)
      if (itemPathLower === seriesPathLower || itemPathLower.startsWith(seriesPathLower + '/')) return true;
    }
    if (seriesSlug && seriesSlug.length > 2) {
      const seriesSlugDecoded = _decodePathSafe(seriesSlug).toLowerCase();
      // Slug must appear as a full path segment (preceded by / and followed by / or end), so "-raw" variant does not match
      if (itemPathLower === seriesSlugDecoded || itemPathLower.endsWith('/' + seriesSlugDecoded) || itemPathLower.includes('/' + seriesSlugDecoded + '/')) return true;
    }
    const normSeries = seriesUrl.replace(/\/+$/, '');
    if (itemUrl.startsWith(seriesUrl) || itemUrl.startsWith(normSeries + '/')) return true;
    const itemNorm = itemUrl.replace(/^https?:\/\/www\./i, 'https://');
    const seriesNorm = seriesUrl.replace(/^https?:\/\/www\./i, 'https://');
    if (itemNorm.includes(seriesNorm) || itemUrl.includes(seriesUrl)) return true;
    return false;
  } catch (e) {
    return false;
  }
}

// Function to get chapter from standard browser history
// ignoreBeforeTimestamp: if set, only consider history entries with lastVisitTime after this (ms). Used when user manually edited lastReadChapter.
async function getChapterFromHistory(seriesUrl, seriesTitle, ignoreBeforeTimestamp = 0) {
  console.log(`[HISTORY DEBUG] getChapterFromHistory called for URL: ${seriesUrl}, Title: ${seriesTitle}`);

  if (typeof browser === "undefined" || typeof browser.history === "undefined") {
    console.warn("[HISTORY DEBUG] browser.history API is undefined. Cannot search history. Returning 0.");
    return 0;
  }

  if (!seriesUrl) {
    console.log("[HISTORY DEBUG] Exiting getChapterFromHistory: seriesUrl is null or empty.");
    return 0;
  }

  let latestReadChapterInHistory = 0;
  try {
    const seriesHostname = new URL(seriesUrl).hostname;
    const { path: seriesPath, slug: seriesSlug } = _getSeriesPathAndSlug(seriesUrl);
    let historyItems = [];

    if (seriesHostname.includes("bato.to") || seriesHostname.includes("mto.to")) {
      console.log(`[HISTORY DEBUG] Bato.to/Mto.to series. Searching history with hostname: '${seriesHostname}' and full series title: '${seriesTitle}'`);
      historyItems = await browser.history.search({
        text: seriesHostname,
        maxResults: 100000,
        startTime: 0 
      });
      historyItems = historyItems.filter(hItem => hItem.title && hItem.title.toLowerCase().includes(seriesTitle.toLowerCase().substring(0, Math.min(seriesTitle.length, 20))));
      console.log(`[HISTORY DEBUG] Found ${historyItems.length} history items potentially related to '${seriesTitle}' on host '${seriesHostname}' after initial filter.`);
    } else {
      const seenUrls = new Set();
      const allCandidates = [];
      allCandidates.push(...(await browser.history.search({ text: seriesUrl, maxResults: 100000, startTime: 0 })));
      allCandidates.push(...(await browser.history.search({ text: seriesHostname, maxResults: 100000, startTime: 0 })));
      const altHost = seriesHostname.startsWith('www.') ? seriesHostname.slice(4) : 'www.' + seriesHostname;
      allCandidates.push(...(await browser.history.search({ text: altHost, maxResults: 100000, startTime: 0 })));
      const normPath = seriesPath || new URL(seriesUrl).pathname.replace(/\/+$/, '');
      const slug = seriesSlug || normPath.split('/').filter(Boolean).pop() || '';
      // Madara/WordPress (e.g. webtoonscan): chapter URLs live under series path; search by path and by slug to find chapter pages
      if (normPath && normPath.length > 10) {
        allCandidates.push(...(await browser.history.search({ text: normPath, maxResults: 100000, startTime: 0 })));
      }
      if (slug && slug.length > 8) {
        allCandidates.push(...(await browser.history.search({ text: slug, maxResults: 100000, startTime: 0 })));
      }
      const seriesHostNorm = _normalizeHostname(seriesHostname);
      for (const h of allCandidates) {
        if (seenUrls.has(h.url)) continue;
        // Only consider history from the same host so we don't mix series (e.g. "My Daughter" vs "But You're The Same Age As My Daughter" when slug is "my-daughter")
        try {
          const itemHostNorm = _normalizeHostname(new URL(h.url).hostname);
          if (itemHostNorm !== seriesHostNorm) continue;
        } catch (e) { continue; }
        let related = _isHistoryItemRelatedToSeries(h.url, seriesUrl, normPath, slug, seriesTitle);
        if (!related && normPath && h.url) {
          try {
            const itemPath = _decodePathSafe(new URL(h.url).pathname.replace(/\/+$/, '')).toLowerCase();
            const normPathLower = normPath.toLowerCase();
            if (itemPath === normPathLower || itemPath.startsWith(normPathLower + '/')) related = true;
          } catch (e) { /* skip */ }
        }
        if (!related && slug && slug.length > 2 && h.url) {
          try {
            const itemPath = _decodePathSafe(new URL(h.url).pathname.replace(/\/+$/, '')).toLowerCase();
            const slugLower = slug.toLowerCase();
            if (itemPath === slugLower || itemPath.endsWith('/' + slugLower) || itemPath.includes('/' + slugLower + '/')) related = true;
          } catch (e) { /* skip */ }
        }
        if (!related && seriesTitle && h.title && h.title.toLowerCase().includes((seriesTitle || '').toLowerCase().substring(0, Math.min((seriesTitle || '').length, 20)))) related = true;
        if (related) {
          seenUrls.add(h.url);
          historyItems.push(h);
        }
      }
      // Fallback for Madara/webtoonscan: if still no items, accept any same-host URL whose path is series path or series path + / (chapter URL)
      if (historyItems.length === 0 && normPath) {
        const seriesPathLower = _decodePathSafe(normPath).toLowerCase();
        for (const h of allCandidates) {
          if (seenUrls.has(h.url)) continue;
          try {
            const itemHost = _normalizeHostname(new URL(h.url).hostname);
            const seriesHost = _normalizeHostname(seriesHostname);
            if (itemHost !== seriesHost) continue;
            const itemPath = _decodePathSafe(new URL(h.url).pathname.replace(/\/+$/, '')).toLowerCase();
            if (itemPath === seriesPathLower || itemPath.startsWith(seriesPathLower + '/')) {
              seenUrls.add(h.url);
              historyItems.push(h);
            }
          } catch (e) { /* skip */ }
        }
        if (historyItems.length > 0) {
          console.log(`[HISTORY DEBUG] Fallback path-prefix match found ${historyItems.length} items for ${seriesHostname}`);
        }
      }
      console.log(`[HISTORY DEBUG] Found ${historyItems.length} history items for non-Bato series (host: ${seriesHostname})`);
    }

    if (ignoreBeforeTimestamp > 0) {
      const before = historyItems.length;
      historyItems = historyItems.filter(h => (h.lastVisitTime || 0) > ignoreBeforeTimestamp);
      console.log(`[HISTORY DEBUG] Filtered to ${historyItems.length} items after ${ignoreBeforeTimestamp} (ignoring ${before - historyItems.length} pre-edit entries).`);
    }

    latestReadChapterInHistory = _parseChapterFromHistoryItems(historyItems, seriesUrl, "HISTORY", seriesTitle);

  } catch (error) {
    console.error(`[HISTORY DEBUG] Error accessing browser history or processing items for ${seriesUrl}: ${error.name}: ${error.message}`, error);
  }
  console.log(`[HISTORY DEBUG] Returning latestReadChapterInHistory: ${latestReadChapterInHistory} for ${seriesUrl}`);
  return latestReadChapterInHistory;
}

// New function to get chapter from custom extension history
// ignoreBeforeTimestamp: if set, only consider history entries with timestamp after this (ms). Used when user manually edited lastReadChapter.
async function getChapterFromExtensionHistory(seriesUrl, seriesTitle, ignoreBeforeTimestamp = 0) {
  console.log(`[CUSTOM HISTORY DEBUG] getChapterFromExtensionHistory called for URL: ${seriesUrl}, Title: ${seriesTitle}`);
  if (!seriesUrl) {
    console.log("[CUSTOM HISTORY DEBUG] Exiting getChapterFromExtensionHistory: seriesUrl is null or empty.");
    return 0;
  }

  let latestReadChapterInCustomHistory = 0;
  try {
    const data = await browser.storage.local.get("manhwaExtensionHistory");
    const fullCustomHistory = data.manhwaExtensionHistory || [];

    if (fullCustomHistory.length === 0) {
      console.log("[CUSTOM HISTORY DEBUG] manhwaExtensionHistory is empty. No items to process.");
      return 0;
    }
    console.log(`[CUSTOM HISTORY DEBUG] Full manhwaExtensionHistory contains ${fullCustomHistory.length} items. Filtering for series: ${seriesUrl}...`);

    let relevantHistoryItemsForSeries = [];
    const seriesHostname = new URL(seriesUrl).hostname;

    if (seriesHostname.includes("bato.to") || seriesHostname.includes("mto.to")) {
        console.log(`[CUSTOM HISTORY DEBUG] Bato.to/Mto.to series. Filtering by hostname: ${seriesHostname} for series starting with ${seriesUrl}`);
        relevantHistoryItemsForSeries = fullCustomHistory.filter(hItem => {
            try {
                if (!hItem.url) return false;
                if (ignoreBeforeTimestamp > 0 && (hItem.timestamp || 0) <= ignoreBeforeTimestamp) return false;
                // For Bato/Mto, we check hostname and then the parsing logic inside _parseChapterFromHistoryItems
                // will attempt to link based on title or chapter ID in URL, since chapter URLs aren't nested.
                return new URL(hItem.url).hostname === seriesHostname;
            } catch (e) {
                console.warn(`[CUSTOM HISTORY DEBUG] Error during Bato/Mto URL check in filter (hItem.url: ${hItem.url}):`, e.message);
                return false;
            }
        });
    } else {
        const { path: seriesPath, slug: seriesSlug } = _getSeriesPathAndSlug(seriesUrl);
        const normSeriesUrl = seriesUrl.replace(/\/+$/, '');
        console.log(`[CUSTOM HISTORY DEBUG] Standard site. Filtering by seriesUrl/path/slug: ${seriesUrl}`);
        const seriesPathDecoded = _decodePathSafe(seriesPath || '');
        const seriesSlugDecoded = _decodePathSafe(seriesSlug || '');
        const seriesPathLower = seriesPathDecoded.toLowerCase();
        const seriesSlugLower = seriesSlugDecoded.toLowerCase();
        relevantHistoryItemsForSeries = fullCustomHistory.filter(hItem => {
            try {
                if (!hItem.url) return false;
                if (ignoreBeforeTimestamp > 0 && (hItem.timestamp || 0) <= ignoreBeforeTimestamp) return false;
                if (hItem.url.startsWith(seriesUrl) || hItem.url.startsWith(normSeriesUrl + '/')) return true;
                const itemHost = _normalizeHostname(new URL(hItem.url).hostname);
                const host = _normalizeHostname(seriesHostname);
                if (itemHost !== host) return false;
                const itemPath = _decodePathSafe(new URL(hItem.url).pathname.replace(/\/+$/, ''));
                const itemPathLower = itemPath.toLowerCase();
                if (seriesPathLower && (itemPathLower.includes(seriesPathLower) || itemPathLower === seriesPathLower || itemPathLower.startsWith(seriesPathLower + '/'))) return true;
                if (seriesSlugLower && seriesSlugLower.length > 2 && itemPathLower.includes(seriesSlugLower)) return true;
                const itemNorm = hItem.url.replace(/^https?:\/\/www\./i, 'https://');
                const seriesNorm = seriesUrl.replace(/^https?:\/\/www\./i, 'https://');
                return itemNorm.includes(seriesNorm) || hItem.url.includes(seriesUrl);
            } catch (e) {
                console.warn(`[CUSTOM HISTORY DEBUG] Error during standard URL check in filter (seriesUrl: ${seriesUrl}, hItem.url: ${hItem.url}):`, e.message);
                return false;
            }
        });
    }
    
    console.log(`[CUSTOM HISTORY DEBUG] Found ${relevantHistoryItemsForSeries.length} history items for ${seriesUrl} after site-specific filtering.`);

    latestReadChapterInCustomHistory = _parseChapterFromHistoryItems(relevantHistoryItemsForSeries, seriesUrl, "CUSTOM HISTORY");
    
  } catch (error) {
    console.error("[CUSTOM HISTORY DEBUG] Error accessing or processing manhwaExtensionHistory:", error);
  }
  console.log(`[CUSTOM HISTORY DEBUG] Returning latestReadChapterInCustomHistory: ${latestReadChapterInCustomHistory} for ${seriesUrl}`);
  return latestReadChapterInCustomHistory;
}

async function checkAllManhwa(options = {}) {
  console.log("[BACKGROUND] checkAllManhwa triggered");
  const { foldersToCheck } = options;
  const startTime = performance.now();
  let overallCheckStatus = "Processing...";
  let newUpdatesFoundOverall = 0;
  let newChapterDetails = []; 
  let newChaptersByFolder = {};
  let noNewChaptersByFolder = {};
  let updatedManhwaInfoForStorage = false; // Initialize here
  
  // Determine global history source based on environment
  let globalHistorySource;
  let deviceEnvironmentString;
  if (IS_PC_ENVIRONMENT) {
    globalHistorySource = "Standard Browser History";
    deviceEnvironmentString = "PC (using Standard History)";
  } else {
    globalHistorySource = "Custom Extension History (Mobile/Fallback)";
    deviceEnvironmentString = "Mobile/Fallback (using Custom History)";
  }
  console.log(`[BACKGROUND] Device Environment: ${deviceEnvironmentString}`);

  try {
    if (browser && browser.runtime) {
        browser.runtime.sendMessage({ command: "updateCheckStatus", status: "Starting checks...", source: "background" });
    }
    let manhwaList = await getManhwaList();

    // Filter manhwaList if foldersToCheck is provided
    if (foldersToCheck && foldersToCheck.length > 0) {
      console.log(`[BACKGROUND] Checking only for specific folders: ${foldersToCheck.join(', ')}`)
      manhwaList = manhwaList.filter(item => {
        const itemFolderName = item.bookmarkFolderName || "_NoFolder_";
        return foldersToCheck.includes(itemFolderName);
      });
      if (manhwaList.length === 0) {
        overallCheckStatus = `No tracked manhwa found in the selected folder(s): ${foldersToCheck.join(', ')}`;
      } else {
        overallCheckStatus = `Checking manhwa in selected folder(s): ${foldersToCheck.join(', ')}`;
      }
    } else {
      console.log("[BACKGROUND] Checking for all tracked manhwa.");
    }

    if (!manhwaList || manhwaList.length === 0) {
      // Adjust message if it was due to filtering
      if (foldersToCheck && foldersToCheck.length > 0 && overallCheckStatus.startsWith("No tracked manhwa found")) {
        // Message already set
      } else {
        overallCheckStatus = "No manhwa series being tracked (or none in selected folders).";
      }
      
      if (browser && browser.runtime) {
        browser.runtime.sendMessage({ command: "updateCheckStatus", status: overallCheckStatus, source: "background" });
      }
      await browser.storage.local.set({ 
          newChapterUpdates: [], 
          lastCheckStats: { 
              duration: (performance.now() - startTime) / 1000, 
              checkedAt: new Date().toISOString(), 
              updatesFound: 0,
              status: overallCheckStatus, // Save the more specific status
              foldersChecked: foldersToCheck // Optionally store which folders were checked
          },
          groupedCheckResults: { 
              newChaptersByFolder: {},
              noNewChaptersByFolder: {}
          }
      });
      if (browser && browser.runtime) {
        browser.runtime.sendMessage({ 
          command: "fullCheckCompleted", 
          status: overallCheckStatus, 
          duration: (performance.now() - startTime) / 1000,
          newUpdatesCount: 0,
          groupedResults: { 
              newChaptersByFolder: {},
              noNewChaptersByFolder: {}
          },
          foldersChecked: foldersToCheck // Send this info too
        });
      }
      return;
    }

    // Helper to extract hostname from URL for grouping by website
    function getHostname(url) {
      try {
        return new URL(url).hostname;
      } catch {
        return url || "unknown";
      }
    }

    // Helper function to process a single manhwa item
    async function processSingleManhwa(item, index, totalCount) {
      const progressMessage = `Checking ${item.title} (${index + 1}/${totalCount})...`;
      console.log(`[BACKGROUND] ${progressMessage}`);
      if (browser && browser.runtime) {
        browser.runtime.sendMessage({ command: "updateCheckStatus", status: progressMessage, source: "background" });
      }

      let latestChapterOnSite = null;
      let htmlContent = null;
      let effectiveLastReadChapter = validateLastReadChapter(item.lastReadChapter || 0);
      let chapterFromHistory = 0; 
      let historySourceAttempted = globalHistorySource;

      try {
        if (IS_PC_ENVIRONMENT) {
          console.log(`[BACKGROUND] Using ${historySourceAttempted} for ${item.title}`);
          chapterFromHistory = await getChapterFromHistory(item.url, item.title, item.lastReadChapterEditedAt || 0);
        } else {
          console.log(`[BACKGROUND] Using ${historySourceAttempted} for ${item.title}`);
          chapterFromHistory = await getChapterFromExtensionHistory(item.url, item.title, item.lastReadChapterEditedAt || 0);
        }

        if (chapterFromHistory > 0) {
            console.log(`[BACKGROUND] Chapter ${chapterFromHistory} found via ${historySourceAttempted} for ${item.title}.`);
        } else {
            console.log(`[BACKGROUND] No chapter found via ${historySourceAttempted} for ${item.title}.`);
        }
        
        if (chapterFromHistory > effectiveLastReadChapter) {
          console.log(`[BACKGROUND] Updating last read for ${item.title} from history (${historySourceAttempted}): ${chapterFromHistory} (was ${effectiveLastReadChapter})`);
          effectiveLastReadChapter = validateLastReadChapter(chapterFromHistory);
          item.lastReadChapter = effectiveLastReadChapter;
          updatedManhwaInfoForStorage = true;
        }
      } catch (e) {
        console.warn(`[BACKGROUND] Error during history fetching for ${item.title} (attempted: ${historySourceAttempted}): ${e.message}.`);
        historySourceAttempted += " (Error)"; 
      }

      let directParseResult = null;
      latestChapterOnSite = null;

      if (item.url.includes("mangaforfree.com")) {
        console.log(`[BACKGROUND] mangaforfree.com detected. Attempting AJAX parse for ${item.url}.`);
        directParseResult = await fetchChaptersViaMangaForFreeAjax(item);
        latestChapterOnSite = directParseResult;
        if (latestChapterOnSite !== null) {
          console.log(`[BACKGROUND] mangaforfree.com AJAX parse success for ${item.url}, Chapter: ${latestChapterOnSite}`);
        } else {
          console.log(`[BACKGROUND] mangaforfree.com AJAX parse failed for ${item.url}. Will fall back to tab parsing.`);
        }
      } else {
        if (!item.url.includes("omegascans.org")) { 
            htmlContent = await fetchHtml(item.url);
        } 
        
        directParseResult = await parseLatestChapterFromSite(htmlContent, item);
        latestChapterOnSite = directParseResult;
      }
      
      // Fallback to tab-based parsing if direct parse failed
      if (latestChapterOnSite === null || latestChapterOnSite === 0) { 
        console.log(`[BACKGROUND] Direct/AJAX parse result for ${item.title} was ${latestChapterOnSite}. Attempting tab-based parsing.`);
        const tabParseResult = await parseChapterInNewTab(item);
        if (tabParseResult !== null) {
          console.log(`[BACKGROUND] Tab-based parsing for ${item.title} found: ${tabParseResult}. Direct parse was: ${directParseResult}.`);
          if (directParseResult === null || tabParseResult > directParseResult) {
            latestChapterOnSite = tabParseResult;
            console.log(`[BACKGROUND] Using tab result (${latestChapterOnSite}) for ${item.title}.`);
          } else {
            console.log(`[BACKGROUND] Tab result (${tabParseResult}) not better than or equal to direct (${directParseResult}). Sticking with direct for ${item.title}.`);
          }
        } else {
          console.log(`[BACKGROUND] Tab-based parsing did not yield a chapter for ${item.title}. Sticking with direct parse result: ${directParseResult}`);
        }
      }

      const folderName = item.bookmarkFolderName || "_NoFolder_";
      const seriesCheckedAt = new Date().toISOString();
      const processedManhwaInfo = {
        id: item.id,
        title: item.title,
        url: item.url,
        latestChapterOnSite: latestChapterOnSite, 
        lastReadChapter: effectiveLastReadChapter,
        bookmarkFolderName: item.bookmarkFolderName, 
        historySourceUsed: historySourceAttempted,
        checkedAt: seriesCheckedAt
      };

      // Send real-time update for this series
      const seriesUpdate = {
        id: item.id,
        title: item.title,
        url: item.url,
        latestChapterOnSite: latestChapterOnSite,
        lastReadChapter: effectiveLastReadChapter,
        hasUpdate: latestChapterOnSite !== null && latestChapterOnSite > effectiveLastReadChapter,
        timestamp: new Date().toISOString(),
        bookmarkFolderName: item.bookmarkFolderName,
        checkedAt: seriesCheckedAt
      };

      // Send real-time update to UI
      if (browser && browser.runtime) {
        browser.runtime.sendMessage({ 
          command: "seriesUpdateChecked", 
          seriesUpdate: seriesUpdate,
          source: "background" 
        });
      }

      if (latestChapterOnSite !== null && latestChapterOnSite > effectiveLastReadChapter) {
        console.log(`[BACKGROUND] New chapter found for ${item.title}: ${latestChapterOnSite} (last read: ${effectiveLastReadChapter})`);
        return {
          type: 'new',
          folderName,
          processedInfo: processedManhwaInfo,
          updateInfo: {
            id: item.id,
            title: item.title,
            url: item.url,
            latestChapterOnSite: latestChapterOnSite,
            lastReadChapter: effectiveLastReadChapter, 
            timestamp: new Date().toISOString(),
            bookmarkFolderId: item.bookmarkFolderId,
            bookmarkFolderName: item.bookmarkFolderName
          }
        };
      } else {
        if (latestChapterOnSite === null) {
          console.log(`[BACKGROUND] Could not determine latest chapter for ${item.title} after all attempts.`);
        } else {
          console.log(`[BACKGROUND] No new chapter for ${item.title}. Latest on site: ${latestChapterOnSite}, last read: ${effectiveLastReadChapter}`);
        }
        return {
          type: 'no_update',
          folderName,
          processedInfo: processedManhwaInfo
        };
      }
    }

    // Group manhwa by website (hostname) for per-site probe phase
    const byHostname = {};
    for (const item of manhwaList) {
      const h = getHostname(item.url);
      if (!byHostname[h]) byHostname[h] = [];
      byHostname[h].push(item);
    }
    const hostnames = Object.keys(byHostname);
    const totalCount = manhwaList.length;
    console.log(`[BACKGROUND] Found ${hostnames.length} website(s): ${hostnames.join(", ")}`);

    // Phase 1: Probe each website with ONE series first (site may be slow or down)
    const probeResults = await Promise.all(hostnames.map(async (hostname) => {
      const items = byHostname[hostname];
      const probeItem = items[0];
      const isOmega = hostname.includes("omegascans.org");
      let works = false;
      let probeResult = null;

      if (browser && browser.runtime) {
        browser.runtime.sendMessage({
          command: "updateCheckStatus",
          status: `Probing ${hostname} (1 series)...`,
          source: "background"
        });
      }
      console.log(`[BACKGROUND] 🔍 Probing ${hostname} with "${probeItem.title}"...`);

      if (isOmega) {
        const chapter = await parseLatestChapterFromOmegaScansAPI(probeItem);
        works = chapter !== null;
      } else {
        probeResult = await processSingleManhwa(probeItem, 0, totalCount);
        works = probeResult.processedInfo.latestChapterOnSite !== null;
      }

      if (works) {
        console.log(`[BACKGROUND] ✅ Probe passed for ${hostname}`);
      } else {
        console.log(`[BACKGROUND] ⏭️ Skipping ${hostname} - probe failed (site may be down or slow)`);
      }
      return { hostname, items, isOmega, works, probeResult };
    }));

    // Mark skipped websites' series as unchecked (site unavailable)
    for (const pr of probeResults) {
      if (!pr.works) {
        for (const item of pr.items) {
          const folderName = item.bookmarkFolderName || "_NoFolder_";
          if (!noNewChaptersByFolder[folderName]) noNewChaptersByFolder[folderName] = [];
          const processedInfo = {
            id: item.id,
            title: item.title,
            url: item.url,
            latestChapterOnSite: null,
            lastReadChapter: validateLastReadChapter(item.lastReadChapter || 0),
            bookmarkFolderName: item.bookmarkFolderName,
            historySourceUsed: "Skipped (site probe failed)",
            checkedAt: new Date().toISOString()
          };
          noNewChaptersByFolder[folderName].push(processedInfo);
          if (browser && browser.runtime) {
            browser.runtime.sendMessage({
              command: "seriesUpdateChecked",
              seriesUpdate: {
                id: item.id,
                title: item.title,
                url: item.url,
                latestChapterOnSite: null,
                lastReadChapter: processedInfo.lastReadChapter,
                hasUpdate: false,
                timestamp: new Date().toISOString(),
                bookmarkFolderName: item.bookmarkFolderName,
                checkedAt: processedInfo.checkedAt
              },
              source: "background"
            });
          }
        }
      }
    }

    // Phase 2: Process only websites that passed the probe
    const omegaItems = probeResults.filter(pr => pr.works && pr.isOmega).flatMap(pr => pr.items);
    const nonOmegaPassed = probeResults.filter(pr => pr.works && !pr.isOmega);
    const nonOmegaProbeResults = nonOmegaPassed.map(pr => pr.probeResult);
    const nonOmegaRestItems = nonOmegaPassed.flatMap(pr => pr.items.slice(1));

    console.log(`[BACKGROUND] 🔥 Processing ${omegaItems.length} Omega + ${nonOmegaProbeResults.length + nonOmegaRestItems.length} non-Omega series (from sites that passed probe)`);

    // Process non-Omega: include probe results + process remaining items in parallel
    const nonOmegaResults = [
      ...nonOmegaProbeResults,
      ...(nonOmegaRestItems.length > 0
        ? await Promise.all(nonOmegaRestItems.map((item, i) => processSingleManhwa(item, nonOmegaProbeResults.length + i, totalCount)))
        : [])
    ];
    const omegaResults = omegaItems.length > 0 ? await batchProcessOmegaScans(omegaItems) : new Map();

    // Process non-Omega results
    if (nonOmegaResults.length > 0) {
      if (browser && browser.runtime) {
        browser.runtime.sendMessage({
          command: "updateCheckStatus",
          status: `Processed ${nonOmegaResults.length} non-Omega + ${omegaItems.length} Omega series...`,
          source: "background"
        });
      }
      for (const result of nonOmegaResults) {
        if (result.type === 'new') {
          newChapterDetails.push(result.updateInfo);
          if (!newChaptersByFolder[result.folderName]) newChaptersByFolder[result.folderName] = [];
          newChaptersByFolder[result.folderName].push(result.processedInfo);
        } else {
          if (!noNewChaptersByFolder[result.folderName]) noNewChaptersByFolder[result.folderName] = [];
          noNewChaptersByFolder[result.folderName].push(result.processedInfo);
        }
      }
    }

    // Process Omega results and merge into groups
    if (omegaItems.length > 0) {
      for (const item of omegaItems) {
        let latestChapterOnSite = omegaResults.get(item.url);
        let effectiveLastReadChapter = validateLastReadChapter(item.lastReadChapter || 0);
        let chapterFromHistory = 0;
        let historySourceAttempted = globalHistorySource;

        // Get history for this Omega series
        try {
          if (IS_PC_ENVIRONMENT) {
            chapterFromHistory = await getChapterFromHistory(item.url, item.title, item.lastReadChapterEditedAt || 0);
          } else {
            chapterFromHistory = await getChapterFromExtensionHistory(item.url, item.title, item.lastReadChapterEditedAt || 0);
          }

          if (chapterFromHistory > effectiveLastReadChapter) {
            effectiveLastReadChapter = validateLastReadChapter(chapterFromHistory);
            item.lastReadChapter = effectiveLastReadChapter;
            updatedManhwaInfoForStorage = true;
          }
        } catch (e) {
          console.warn(`[BACKGROUND] Error during history fetching for ${item.title}: ${e.message}`);
        }

        const folderName = item.bookmarkFolderName || "_NoFolder_";
        const omegaCheckedAt = new Date().toISOString();
        const processedManhwaInfo = {
          id: item.id,
          title: item.title,
          url: item.url,
          latestChapterOnSite: latestChapterOnSite, 
          lastReadChapter: effectiveLastReadChapter,
          bookmarkFolderName: item.bookmarkFolderName, 
          historySourceUsed: historySourceAttempted,
          checkedAt: omegaCheckedAt
        };

        // Send real-time update for this Omega series
        const omegaSeriesUpdate = {
          id: item.id,
          title: item.title,
          url: item.url,
          latestChapterOnSite: latestChapterOnSite,
          lastReadChapter: effectiveLastReadChapter,
          hasUpdate: latestChapterOnSite !== null && latestChapterOnSite > effectiveLastReadChapter,
          timestamp: new Date().toISOString(),
          bookmarkFolderName: item.bookmarkFolderName,
          checkedAt: omegaCheckedAt
        };

        // Send real-time update to UI
        if (browser && browser.runtime) {
          browser.runtime.sendMessage({ 
            command: "seriesUpdateChecked", 
            seriesUpdate: omegaSeriesUpdate,
            source: "background" 
          });
        }

        if (latestChapterOnSite !== null && latestChapterOnSite > effectiveLastReadChapter) {
          console.log(`[BACKGROUND] New chapter found for ${item.title}: ${latestChapterOnSite} (last read: ${effectiveLastReadChapter})`);
          newChapterDetails.push({
            id: item.id,
            title: item.title,
            url: item.url,
            latestChapterOnSite: latestChapterOnSite,
            lastReadChapter: effectiveLastReadChapter, 
            timestamp: new Date().toISOString(),
            bookmarkFolderId: item.bookmarkFolderId,
            bookmarkFolderName: item.bookmarkFolderName
          });
          if (!newChaptersByFolder[folderName]) {
            newChaptersByFolder[folderName] = [];
          }
          newChaptersByFolder[folderName].push(processedManhwaInfo);
        } else {
          if (latestChapterOnSite === null) {
            console.log(`[BACKGROUND] Could not determine latest chapter for ${item.title} after all API attempts.`);
          } else {
            console.log(`[BACKGROUND] No new chapter for ${item.title}. Latest on site: ${latestChapterOnSite}, last read: ${effectiveLastReadChapter}`);
          }
          if (!noNewChaptersByFolder[folderName]) {
            noNewChaptersByFolder[folderName] = [];
          }
          noNewChaptersByFolder[folderName].push(processedManhwaInfo);
        }
      }
    }

    // Persist manhwaList if any lastReadChapter was updated from history
    if (updatedManhwaInfoForStorage) {
      await saveManhwaList(manhwaList); // manhwaList now contains updated lastReadChapter values
      console.log("[BACKGROUND] Updated manhwaList with latest lastReadChapter values saved to storage.");
    }

    newUpdatesFoundOverall = newChapterDetails.length; // Update count based on the flat list

    if (newUpdatesFoundOverall > 0) {
      if (browser && browser.browserAction) {
        browser.browserAction.setBadgeText({ text: newUpdatesFoundOverall.toString() });
        browser.browserAction.setBadgeBackgroundColor({ color: '#28a745' }); // Green for success
      } else {
        console.warn("[BACKGROUND] browser.browserAction API not available to set badge for updates.");
      }
      overallCheckStatus = `Check complete. ${newUpdatesFoundOverall} new chapter(s) found.`;
    } else {
      if (browser && browser.browserAction) {
        browser.browserAction.setBadgeText({ text: '' }); // Clear badge if no updates
      } else {
        console.warn("[BACKGROUND] browser.browserAction API not available to clear badge.");
      }
      overallCheckStatus = "Check complete. No new chapters found.";
    }
    console.log(`[BACKGROUND] ${overallCheckStatus}`);

  } catch (error) {
    console.error("[BACKGROUND] Error in checkAllManhwa:", error);
    overallCheckStatus = "Error during check. See browser console.";
    if (browser && browser.browserAction) {
      browser.browserAction.setBadgeText({ text: 'ERR' });
      browser.browserAction.setBadgeBackgroundColor({ color: '#dc3545' }); // Red for error
    } else {
      console.warn("[BACKGROUND] browser.browserAction API not available to set badge for error.");
    }
  } finally {
    const endTime = performance.now();
    const durationSeconds = (endTime - startTime) / 1000;
    console.log(`[BACKGROUND] checkAllManhwa finished in ${durationSeconds.toFixed(2)} seconds.`);
    
    const finalStatusMessage = overallCheckStatus; // Use the status determined earlier

    // Clear the custom extension history after the check is complete
    try {
      await browser.storage.local.remove("manhwaExtensionHistory");
      console.log("[BACKGROUND] Cleared manhwaExtensionHistory.");
    } catch (e) {
      console.error("[BACKGROUND] Error clearing manhwaExtensionHistory:", e);
    }

    await browser.storage.local.set({ 
        lastCheckStats: { 
            duration: durationSeconds, 
            checkedAt: new Date().toISOString(),
            updatesFound: newUpdatesFoundOverall,
            status: finalStatusMessage,
            foldersChecked: foldersToCheck, // Store which folders were checked
            // Add global device/history info to lastCheckStats
            deviceEnvironment: deviceEnvironmentString,
            historySourceUsedGlobal: globalHistorySource 
        },
        newChapterUpdates: newChapterDetails, 
        groupedCheckResults: { 
            newChaptersByFolder: newChaptersByFolder,
            noNewChaptersByFolder: noNewChaptersByFolder
        }
    });

    if (browser && browser.runtime) {
        browser.runtime.sendMessage({
          command: "fullCheckCompleted",
          status: finalStatusMessage,
          duration: durationSeconds,
          newUpdatesCount: newUpdatesFoundOverall,
          checkedAt: new Date().toISOString(), // Fix for N/A values
          groupedResults: { 
              newChaptersByFolder: newChaptersByFolder,
              noNewChaptersByFolder: noNewChaptersByFolder
          },
          foldersChecked: foldersToCheck, // Send this info too
          deviceEnvironment: deviceEnvironmentString, // Fix for N/A values
          source: "background"
        });
    }
  }
}

browser.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.command === "closeSelf" && request.tabId) {
    console.log(`[DEBUG background] Received closeSelf command for tabId: ${request.tabId}`);
    if (browser && browser.tabs) {
        browser.tabs.remove(request.tabId).then(() => {
          console.log(`[DEBUG background] Tab ${request.tabId} closed successfully.`);
        }).catch(err => {
          console.error(`[DEBUG background] Error closing tab ${request.tabId}:`, err.message);
        });
    } else {
        console.warn("[BACKGROUND] browser.tabs API not available to close tab.");
    }
    return false; 
  } else if (request.command === "checkManhwa") {
    console.log("[BACKGROUND] 'checkManhwa' command received.", request);
    // Pass folders from request to checkAllManhwa
    checkAllManhwa({ foldersToCheck: request.folders }); 
    sendResponse({ status: "Check process initiated by background script for specified folders." });
    return false; 
  } else if (request.command === "getBookmarkFolders") {
    console.log("[BACKGROUND] 'getBookmarkFolders' command received.");
    Promise.all([
      getManhwaList(),
      browser.storage.local.get(['persistentFolders', 'lastCheckStats'])
    ]).then(([manhwaList, storageData]) => {
      // Get current folders from manhwa list
      const currentFolders = new Set();
      if (manhwaList && manhwaList.length > 0) {
        manhwaList.forEach(item => {
          currentFolders.add(item.bookmarkFolderName || "_NoFolder_");
        });
      }
      
      // Get persistent folders (never delete these)
      const persistentFolders = new Set(storageData.persistentFolders || []);
      
      // Get last checked folders to maintain selection
      const lastCheckedFolders = (storageData.lastCheckStats && storageData.lastCheckStats.foldersChecked) 
        ? storageData.lastCheckStats.foldersChecked 
        : [];
      
      // Merge current and persistent folders
      const allFolders = new Set([...currentFolders, ...persistentFolders]);
      
      // Update persistent folders storage
      const updatedPersistentFolders = Array.from(allFolders);
      browser.storage.local.set({ persistentFolders: updatedPersistentFolders });
      
      const sortedFolders = Array.from(allFolders).sort();
      sendResponse({ 
        folders: sortedFolders,
        lastCheckedFolders: lastCheckedFolders
      });
    }).catch(error => {
      console.error("[BACKGROUND] Error fetching manhwa list for getBookmarkFolders:", error);
      sendResponse({ folders: [], lastCheckedFolders: [], error: error.message });
    });
    return true; // Indicates that sendResponse will be called asynchronously.
  }
  // return true; // Keep this commented unless other async handlers are added.
}); 

// Listen for tab updates to build a custom history
browser.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.url && (tab.url.startsWith('http://') || tab.url.startsWith('https://'))) {
    try {
      // No longer check against manhwaList before logging. Log all completed http/https navigations.
      let data = await browser.storage.local.get("manhwaExtensionHistory");
      let history = data.manhwaExtensionHistory || [];

      // Optional: Prevent logging exact same URL consecutively if desired
      if (history.length > 0 && history[history.length - 1].url === tab.url) {
        // console.log(`[CUSTOM HISTORY] URL ${tab.url} is same as last logged. Skipping.`);
        return;
      }

      history.push({ url: tab.url, title: tab.title, timestamp: Date.now() });
      
      // Limit history size to prevent excessive storage use
      if (history.length > 2000) { // Keep the last 2000 relevant history items
        history = history.slice(history.length - 2000);
      }

      await browser.storage.local.set({ manhwaExtensionHistory: history });
      // Consider making this log less verbose or conditional as it will log for every page.
      // console.log(`[CUSTOM HISTORY] Logged visit to ${tab.url}. History size: ${history.length}`);
      
    } catch (error) {
      console.error("[CUSTOM HISTORY] Error in tabs.onUpdated listener:", error);
    }
  }
});

// Listen for clicks on the browser action icon
browser.browserAction.onClicked.addListener((tab) => {
  browser.tabs.create({
    url: browser.runtime.getURL("popup.html")
  });
});
