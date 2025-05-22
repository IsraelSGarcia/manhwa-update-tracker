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

async function parseLatestChapterFromSite(htmlContent, item) {
  if (!item || !item.siteConfig) {
    return null;
  }
  
  if (item.url.includes("omegascans.org")) {
    const apiChapter = await parseLatestChapterFromOmegaScansAPI(item);
    if (apiChapter !== null) {
        return apiChapter; 
    }
    return null; 
  }

  if (!htmlContent) {
    return null;
  }

  const { latestChapterSelector } = item.siteConfig;
  let foundChapter = null;

  if (latestChapterSelector && latestChapterSelector.trim() !== "") {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(htmlContent, "text/html");
      const chapterElements = doc.querySelectorAll(latestChapterSelector); 
      
      let highestChapterFromSelector = -1;

      if (chapterElements.length > 0) {
        chapterElements.forEach(element => {
            const chapterText = element.textContent.trim();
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
            return foundChapter;
        }
      }
    } catch (e) {
      // Error with CSS selector
    }
  }

  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(htmlContent, "text/html");
    
    doc.querySelectorAll('script, style, noscript, iframe, head').forEach(el => el.remove());
    
    const bodyText = doc.body ? doc.body.textContent : htmlContent; 

    const chapterRegex = new RegExp(
        '(?:\b(?:Chapter|Ch\.|Ch|Episode|Ep\.|Ep|Capítulo|Capitulo|Cap\.|Cap|ตอนที่|ตอน)\s*\:?\s*)(\d+)(?:\.(\d+))?',
        'gi' 
    );

    let potentialChapters = [];
    let match;
    while ((match = chapterRegex.exec(bodyText)) !== null) {
        let chapterNumberString = match[1];
        if (match[2]) { 
            chapterNumberString += "." + match[2];
        }
        const chapterNum = parseFloat(chapterNumberString);
        if (!isNaN(chapterNum)) {
            potentialChapters.push(chapterNum);
        }
    }

    if (potentialChapters.length === 0) {
      return null;
    }

    const uniqueChapters = [...new Set(potentialChapters)].sort((a, b) => b - a);

    for (const potentialLatest of uniqueChapters) {
      const N = Math.floor(potentialLatest); 

      if (N <= 2) { 
        return potentialLatest;
      }

      const precedingFound = uniqueChapters.some(ch => Math.floor(ch) === N - 1 || Math.floor(ch) === N - 2);
      
      if (precedingFound) {
        return potentialLatest;
      }
    }

    if (uniqueChapters.length > 0) {
        return uniqueChapters[0];
    }

  } catch (e) {
    // Error during generic search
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
    // Error clearing updates
  }

  for (let i = 0; i < manhwaList.length; i++) {
    const item = manhwaList[i];

    try {
        const chapterFromHistory = await getChapterFromHistory(item.url, item.title);
        if (chapterFromHistory !== null && chapterFromHistory > item.lastReadChapter) {
            manhwaList[i].lastReadChapter = chapterFromHistory; 
        } else if (chapterFromHistory !== null) {
            // History not newer
        }
    } catch (e) {
        // Error checking history
    }
    
    let effectiveLastReadChapter = manhwaList[i].lastReadChapter; 

    const htmlContent = await fetchHtml(item.url);
    if (!htmlContent) {
      errorsEncountered++;
      continue;
    }

    const latestChapterOnSite = await parseLatestChapterFromSite(htmlContent, item);

    if (latestChapterOnSite !== null) {
      if (latestChapterOnSite > effectiveLastReadChapter) {
        updatesFound++;
        newChapterDetails.push({
          id: item.id,
          title: item.title,
          url: item.url,
          lastReadChapter: effectiveLastReadChapter, 
          latestChapterOnSite: latestChapterOnSite
        });
      }
    } else {
      errorsEncountered++;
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
  if (request.command === "checkManhwa") {
    checkAllManhwa().then(responseDetails => {
      sendResponse(responseDetails);
    }).catch(error => {
      sendResponse({ status: "Error: " + error.message, error: true, updates: 0 });
    });
    return true; 
  }
  // Removed "checkBookmarkFolder" command handler and "importBookmarkFolder" command handler
}); 