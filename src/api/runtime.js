/**
 * Runtime API abstraction layer
 * Handles differences between browser extension runtime and website
 */
class RuntimeAPI {
  constructor(environment) {
    this.env = environment; // 'extension' or 'website'
    this.listeners = [];
  }

  sendMessage(message) {
    if (this.env === 'extension') {
      return browser.runtime.sendMessage(message);
    } else {
      // Website: dispatch custom event
      const event = new CustomEvent('manhwa-runtime-message', { detail: message });
      window.dispatchEvent(event);
      
      // Return a promise that resolves when a response is received
      return new Promise((resolve) => {
        const responseListener = (e) => {
          if (e.detail && e.detail.command === `${message.command}_response`) {
            window.removeEventListener('manhwa-runtime-response', responseListener);
            resolve(e.detail);
          }
        };
        window.addEventListener('manhwa-runtime-response', responseListener);
        
        // Auto-resolve after timeout if no response
        setTimeout(() => {
          window.removeEventListener('manhwa-runtime-response', responseListener);
          resolve({ status: 'no_response' });
        }, 1000);
      });
    }
  }

  onMessage(callback) {
    if (this.env === 'extension') {
      browser.runtime.onMessage.addListener(callback);
    } else {
      // Website: listen for custom events
      const listener = (event) => {
        callback(event.detail, { tab: { id: null } }, (response) => {
          // Send response back as custom event
          const responseEvent = new CustomEvent('manhwa-runtime-response', {
            detail: { ...response, command: `${event.detail.command}_response` }
          });
          window.dispatchEvent(responseEvent);
        });
      };
      window.addEventListener('manhwa-runtime-message', listener);
      this.listeners.push({ listener, callback });
    }
  }

  getURL(path) {
    if (this.env === 'extension') {
      return browser.runtime.getURL(path);
    } else {
      // Website: return relative path
      return path;
    }
  }

  openOptionsPage() {
    if (this.env === 'extension') {
      browser.runtime.openOptionsPage();
    } else {
      // Website: navigate to options page
      window.location.href = 'options.html';
    }
  }

  // Cleanup listeners
  removeAllListeners() {
    this.listeners.forEach(({ listener }) => {
      window.removeEventListener('manhwa-runtime-message', listener);
    });
    this.listeners = [];
  }
}

// Export for both CommonJS (Node.js) and ES modules
if (typeof module !== 'undefined' && module.exports) {
  module.exports = RuntimeAPI;
}
if (typeof window !== 'undefined') {
  window.RuntimeAPI = RuntimeAPI;
}
