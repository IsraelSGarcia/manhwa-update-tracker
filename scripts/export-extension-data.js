/**
 * Script to export ALL extension data including browser history, bookmarks, etc.
 * Run this from the extension's context (browser console or via a button in options)
 * 
 * Exports:
 * - Extension storage data (manhwaList, stats, etc.)
 * - Browser history (relevant to tracked manhwa)
 * - Bookmarks (all bookmarks, especially those related to tracked series)
 * - Custom extension history
 */
async function exportExtensionData(options = {}) {
  const {
    includeHistory = true,
    includeBookmarks = true,
    historyMaxResults = 1000,
    bookmarkFilter = null // Optional: filter bookmarks by URL pattern
  } = options;

  try {
    console.log('[EXPORT] Starting comprehensive data export...');

    // 1. Get all extension storage data
    const storageData = await browser.storage.local.get([
      'manhwaList',
      'lastCheckStats',
      'groupedCheckResults',
      'newChapterUpdates',
      'persistentFolders',
      'manhwaExtensionHistory'
    ]);

    const exportData = {
      exportDate: new Date().toISOString(),
      version: '2.0',
      source: 'extension',
      metadata: {
        browserInfo: navigator.userAgent,
        timestamp: Date.now()
      },
      data: {
        // Extension storage
        extensionStorage: {
          manhwaList: storageData.manhwaList || [],
          lastCheckStats: storageData.lastCheckStats || null,
          groupedCheckResults: storageData.groupedCheckResults || null,
          newChapterUpdates: storageData.newChapterUpdates || [],
          persistentFolders: storageData.persistentFolders || [],
          manhwaExtensionHistory: storageData.manhwaExtensionHistory || []
        },
        // Browser history
        browserHistory: null,
        // Bookmarks
        bookmarks: null
      }
    };

    // 2. Get browser history (related to tracked manhwa URLs)
    if (includeHistory && typeof browser !== 'undefined' && browser.history) {
      try {
        console.log('[EXPORT] Fetching browser history...');
        const manhwaList = storageData.manhwaList || [];
        
        // Collect all unique hostnames/domains from tracked manhwa
        const domains = new Set();
        const urls = new Set();
        
        manhwaList.forEach(manhwa => {
          if (manhwa.url) {
            try {
              const url = new URL(manhwa.url);
              domains.add(url.hostname);
              urls.add(manhwa.url);
            } catch (e) {
              console.warn(`[EXPORT] Invalid URL in manhwa list: ${manhwa.url}`);
            }
          }
        });

        // Get history items for each domain
        const allHistoryItems = [];
        for (const domain of domains) {
          try {
            const historyItems = await browser.history.search({
              text: domain,
              maxResults: Math.min(historyMaxResults, 500), // Limit per domain
              startTime: 0
            });
            allHistoryItems.push(...historyItems);
          } catch (error) {
            console.warn(`[EXPORT] Error fetching history for ${domain}:`, error);
          }
        }

        // Also search for specific URLs
        for (const url of urls) {
          try {
            const historyItems = await browser.history.search({
              text: url,
              maxResults: 50,
              startTime: 0
            });
            allHistoryItems.push(...historyItems);
          } catch (error) {
            console.warn(`[EXPORT] Error fetching history for ${url}:`, error);
          }
        }

        // Remove duplicates (same URL + visitTime)
        const uniqueHistory = new Map();
        allHistoryItems.forEach(item => {
          const key = `${item.url}_${item.visitTime || 0}`;
          if (!uniqueHistory.has(key)) {
            uniqueHistory.set(key, item);
          }
        });

        exportData.data.browserHistory = Array.from(uniqueHistory.values());
        console.log(`[EXPORT] Exported ${exportData.data.browserHistory.length} history items`);
      } catch (error) {
        console.error('[EXPORT] Error fetching browser history:', error);
        exportData.data.browserHistory = { error: error.message };
      }
    }

    // 3. Get bookmarks
    if (includeBookmarks && typeof browser !== 'undefined' && browser.bookmarks) {
      try {
        console.log('[EXPORT] Fetching bookmarks...');
        const bookmarkTree = await browser.bookmarks.getTree();
        
        // Flatten bookmark tree
        function flattenBookmarks(bookmarks, result = []) {
          for (const bookmark of bookmarks) {
            if (bookmark.url) {
              // Only include bookmarks with URLs
              if (!bookmarkFilter || bookmark.url.includes(bookmarkFilter)) {
                result.push({
                  id: bookmark.id,
                  title: bookmark.title,
                  url: bookmark.url,
                  dateAdded: bookmark.dateAdded,
                  dateGroupModified: bookmark.dateGroupModified
                });
              }
            }
            if (bookmark.children) {
              flattenBookmarks(bookmark.children, result);
            }
          }
          return result;
        }

        const allBookmarks = flattenBookmarks(bookmarkTree);
        exportData.data.bookmarks = allBookmarks;
        console.log(`[EXPORT] Exported ${allBookmarks.length} bookmarks`);
      } catch (error) {
        console.error('[EXPORT] Error fetching bookmarks:', error);
        exportData.data.bookmarks = { error: error.message };
      }
    }

    // Create downloadable JSON file
    const jsonString = JSON.stringify(exportData, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    
    const a = document.createElement('a');
    a.href = url;
    a.download = `manhwa-checker-full-export-${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    console.log('[EXPORT] Export complete!');
    console.log('[EXPORT] Data includes:');
    console.log(`  - ${exportData.data.extensionStorage.manhwaList.length} tracked manhwa`);
    console.log(`  - ${exportData.data.browserHistory?.length || 0} history items`);
    console.log(`  - ${exportData.data.bookmarks?.length || 0} bookmarks`);

    return exportData;
  } catch (error) {
    console.error('[EXPORT] Export failed:', error);
    throw error;
  }
}

      // Create downloadable JSON file
      const jsonString = JSON.stringify(exportData, null, 2);
      const blob = new Blob([jsonString], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      
      const a = document.createElement('a');
      a.href = url;
      a.download = `manhwa-checker-export-${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      resolve(exportData);
    } catch (error) {
      reject(error);
    }
  });
}

// If running in extension context
if (typeof browser !== 'undefined') {
  // Make available globally
  window.exportExtensionData = exportExtensionData;
  
  // Also expose via browser.runtime
  if (browser.runtime && browser.runtime.onMessage) {
    browser.runtime.onMessage.addListener((request, sender, sendResponse) => {
      if (request.command === 'exportExtensionData') {
        exportExtensionData()
          .then(data => sendResponse({ success: true, data }))
          .catch(error => sendResponse({ success: false, error: error.message }));
        return true; // Async response
      }
    });
  }
}

// If running as Node.js script
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { exportExtensionData };
}
