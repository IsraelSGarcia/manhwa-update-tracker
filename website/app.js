/**
 * Website Application Entry Point
 * Uses shared codebase with website-specific adaptations
 */

// Import shared modules (using dynamic import for compatibility)
let StorageAPI, RuntimeAPI, ManhwaManager;

async function loadModules() {
  try {
    const storageModule = await import('../src/api/storage.js');
    const runtimeModule = await import('../src/api/runtime.js');
    const managerModule = await import('../src/core/manhwa-manager.js');
    
    StorageAPI = storageModule.StorageAPI || storageModule.default;
    RuntimeAPI = runtimeModule.RuntimeAPI || runtimeModule.default;
    ManhwaManager = managerModule.ManhwaManager || managerModule.default;
    
    return true;
  } catch (error) {
    console.error('Error loading modules:', error);
    // Fallback: try global versions
    if (typeof window !== 'undefined') {
      StorageAPI = window.StorageAPI;
      RuntimeAPI = window.RuntimeAPI;
      ManhwaManager = window.ManhwaManager;
      return typeof StorageAPI !== 'undefined';
    }
    return false;
  }
}

// Initialize APIs (will be set after modules load)
let storage, runtime, manhwaManager;

// Initialize app
async function initApp() {
  // Load modules first
  const modulesLoaded = await loadModules();
  if (!modulesLoaded) {
    document.getElementById('app-container').innerHTML = `
      <div class="section">
        <p class="status-message error">Error: Could not load required modules. Please check the console.</p>
      </div>
    `;
    return;
  }
  
  // Initialize APIs for website environment
  storage = new StorageAPI('website');
  runtime = new RuntimeAPI('website');
  manhwaManager = new ManhwaManager(storage);
  console.log('[WEBSITE] Initializing Manhwa Checker website...');
  
  // Set up import functionality
  const importFileInput = document.getElementById('importDataFile');
  const importButton = document.getElementById('importDataButton');
  const importStatus = document.getElementById('importStatus');
  
  if (importButton) {
    importButton.addEventListener('click', async () => {
      const file = importFileInput.files[0];
      if (!file) {
        showStatus(importStatus, 'Please select a file first.', 'warning');
        return;
      }
      
      try {
        const text = await file.text();
        const data = JSON.parse(text);
        
        // Handle both old format (v1.0) and new format (v2.0 with full data)
        if (data.source === 'extension' && data.data) {
          // New format with extensionStorage, browserHistory, bookmarks
          if (data.version === '2.0' && data.data.extensionStorage) {
            // Import extension storage data
            await manhwaManager.importData({
              exportDate: data.exportDate,
              version: data.version,
              source: data.source,
              data: data.data.extensionStorage
            });
            
            // Store browser history and bookmarks for potential future use
            if (data.data.browserHistory) {
              localStorage.setItem('manhwa_importedBrowserHistory', JSON.stringify(data.data.browserHistory));
            }
            if (data.data.bookmarks) {
              localStorage.setItem('manhwa_importedBookmarks', JSON.stringify(data.data.bookmarks));
            }
            
            const historyCount = Array.isArray(data.data.browserHistory) ? data.data.browserHistory.length : 0;
            const bookmarkCount = Array.isArray(data.data.bookmarks) ? data.data.bookmarks.length : 0;
            
            showStatus(importStatus, 
              `Data imported! ${data.data.extensionStorage.manhwaList?.length || 0} manhwa, ${historyCount} history items, ${bookmarkCount} bookmarks. Reloading...`, 
              'success');
          } else {
            // Old format or direct data
            await manhwaManager.importData(data);
            showStatus(importStatus, 'Data imported successfully! Reloading...', 'success');
          }
          
          // Reload the app after a short delay
          setTimeout(() => {
            loadAppContent();
          }, 1000);
        } else {
          throw new Error('Invalid data format');
        }
      } catch (error) {
        showStatus(importStatus, `Error importing data: ${error.message}`, 'error');
      }
    });
  }
  
  // Load app content
  await loadAppContent();
}

async function loadAppContent() {
  const container = document.getElementById('app-container');
  if (!container) return;
  
  // Get manhwa list
  const manhwaList = await manhwaManager.getManhwaList();
  
  if (manhwaList.length === 0) {
    container.innerHTML = `
      <div class="section">
        <p>No manhwa tracked yet. Import extension data or add some manually.</p>
      </div>
    `;
    return;
  }
  
  // Render manhwa list
  let html = '<div class="section"><h2>Tracked Manhwa</h2><ul>';
  
  manhwaList.forEach(manhwa => {
    html += `
      <li>
        <h4>${manhwa.title}</h4>
        <p>URL: <a href="${manhwa.url}" target="_blank">${manhwa.url}</a></p>
        <p>Last Read: ${manhwa.lastReadChapter || 0}</p>
      </li>
    `;
  });
  
  html += '</ul></div>';
  container.innerHTML = html;
}

function showStatus(element, message, type = 'info') {
  if (!element) return;
  
  element.textContent = message;
  element.className = `status-message ${type}`;
  element.classList.remove('hidden');
  
  if (type === 'success') {
    setTimeout(() => {
      element.classList.add('hidden');
    }, 3000);
  }
}

// Initialize when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}

// Hot reload support for development
if (import.meta.hot) {
  import.meta.hot.accept(() => {
    console.log('[WEBSITE] Hot reload detected, reinitializing...');
    initApp();
  });
}
