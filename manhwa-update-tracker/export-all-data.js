/**
 * Export ALL extension data including browser history, bookmarks, etc.
 * Add this to options.js or use from browser console
 * 
 * Usage:
 *   exportExtensionData() - Export everything
 *   exportExtensionData({ includeHistory: false }) - Skip history
 *   exportExtensionData({ includeBookmarks: false }) - Skip bookmarks
 */
async function exportExtensionData(options = {}) {
  const {
    includeHistory = true,
    includeBookmarks = true,
    historyMaxResults = 100000,
    bookmarkFilter = null
  } = options;

  try {
    console.log('[EXPORT] Starting comprehensive data export...');

    // 1. Get all extension storage data
    const storageData = await browser.storage.local.get(null); // Get everything

    const exportData = {
      exportDate: new Date().toISOString(),
      version: '2.0',
      source: 'extension',
      metadata: {
        browserInfo: navigator.userAgent,
        timestamp: Date.now()
      },
      data: {
        extensionStorage: storageData,
        browserHistory: null,
        bookmarks: null
      }
    };

    // 2. Get browser history (related to tracked manhwa URLs)
    if (includeHistory && typeof browser !== 'undefined' && browser.history) {
      try {
        console.log('[EXPORT] Fetching browser history...');
        const manhwaList = storageData.manhwaList || [];
        
        const domains = new Set();
        const urls = new Set();
        
        manhwaList.forEach(manhwa => {
          if (manhwa.url) {
            try {
              const url = new URL(manhwa.url);
              domains.add(url.hostname);
              urls.add(manhwa.url);
            } catch (e) {
              console.warn(`[EXPORT] Invalid URL: ${manhwa.url}`);
            }
          }
        });

        const allHistoryItems = [];
        for (const domain of domains) {
          try {
            const historyItems = await browser.history.search({
              text: domain,
              maxResults: historyMaxResults,
              startTime: 0
            });
            allHistoryItems.push(...historyItems);
          } catch (error) {
            console.warn(`[EXPORT] Error fetching history for ${domain}:`, error);
          }
        }

        for (const url of urls) {
          try {
            const historyItems = await browser.history.search({
              text: url,
              maxResults: historyMaxResults,
              startTime: 0
            });
            allHistoryItems.push(...historyItems);
          } catch (error) {
            console.warn(`[EXPORT] Error fetching history for ${url}:`, error);
          }
        }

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
        
        function flattenBookmarks(bookmarks, result = []) {
          for (const bookmark of bookmarks) {
            if (bookmark.url) {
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
    console.log(`  - ${exportData.data.extensionStorage.manhwaList?.length || 0} tracked manhwa`);
    console.log(`  - ${exportData.data.browserHistory?.length || 0} history items`);
    console.log(`  - ${exportData.data.bookmarks?.length || 0} bookmarks`);

    return exportData;
  } catch (error) {
    console.error('[EXPORT] Export failed:', error);
    throw error;
  }
}

// Make available globally
if (typeof window !== 'undefined') {
  window.exportExtensionData = exportExtensionData;
}

// Also expose via browser.runtime
if (typeof browser !== 'undefined' && browser.runtime && browser.runtime.onMessage) {
  browser.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.command === 'exportExtensionData') {
      exportExtensionData(request.options || {})
        .then(data => sendResponse({ success: true, data }))
        .catch(error => sendResponse({ success: false, error: error.message }));
      return true;
    }
  });
}
