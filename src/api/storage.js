/**
 * Storage API abstraction layer
 * Handles differences between browser extension storage and website localStorage
 */
class StorageAPI {
  constructor(environment) {
    this.env = environment; // 'extension' or 'website'
  }

  async get(keys) {
    if (this.env === 'extension') {
      const result = await browser.storage.local.get(keys);
      return result;
    } else {
      // Website: use localStorage
      if (Array.isArray(keys)) {
        const result = {};
        keys.forEach(key => {
          const storageKey = `manhwa_${key}`;
          const value = localStorage.getItem(storageKey);
          if (value !== null) {
            try {
              result[key] = JSON.parse(value);
            } catch (e) {
              result[key] = value;
            }
          }
        });
        return result;
      } else if (typeof keys === 'string') {
        const storageKey = `manhwa_${keys}`;
        const value = localStorage.getItem(storageKey);
        if (value !== null) {
          try {
            return { [keys]: JSON.parse(value) };
          } catch (e) {
            return { [keys]: value };
          }
        }
        return {};
      } else {
        // Get all manhwa-related keys
        const result = {};
        for (let i = 0; i < localStorage.length; i++) {
          const storageKey = localStorage.key(i);
          if (storageKey.startsWith('manhwa_')) {
            const key = storageKey.replace('manhwa_', '');
            try {
              result[key] = JSON.parse(localStorage.getItem(storageKey));
            } catch (e) {
              result[key] = localStorage.getItem(storageKey);
            }
          }
        }
        return result;
      }
    }
  }

  async set(items) {
    if (this.env === 'extension') {
      await browser.storage.local.set(items);
    } else {
      // Website: use localStorage with manhwa_ prefix
      Object.keys(items).forEach(key => {
        const storageKey = `manhwa_${key}`;
        const value = items[key];
        localStorage.setItem(storageKey, JSON.stringify(value));
      });
    }
  }

  async remove(keys) {
    if (this.env === 'extension') {
      await browser.storage.local.remove(keys);
    } else {
      // Website: use localStorage
      const keysArray = Array.isArray(keys) ? keys : [keys];
      keysArray.forEach(key => {
        const storageKey = `manhwa_${key}`;
        localStorage.removeItem(storageKey);
      });
    }
  }

  async clear() {
    if (this.env === 'extension') {
      await browser.storage.local.clear();
    } else {
      // Website: clear all manhwa-related keys
      const keysToRemove = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key.startsWith('manhwa_')) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach(key => localStorage.removeItem(key));
    }
  }
}

// Export for both CommonJS (Node.js) and ES modules
if (typeof module !== 'undefined' && module.exports) {
  module.exports = StorageAPI;
}
if (typeof window !== 'undefined') {
  window.StorageAPI = StorageAPI;
}
