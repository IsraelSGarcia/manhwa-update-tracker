"""
Firefox Nightly Browser Helper using Playwright
Alternative to Selenium - creates a clean testing environment.
Note: Playwright doesn't directly support using existing profiles,
but this is good for isolated testing.
"""
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright, Browser, BrowserContext, Page
import platform


def find_firefox_nightly_path():
    """Find Firefox Nightly installation path based on OS."""
    system = platform.system()
    
    if system == "Windows":
        possible_paths = [
            os.path.expanduser(r"~\AppData\Local\Nightly\firefox.exe"),
            r"C:\Program Files\Nightly\firefox.exe",
            r"C:\Program Files (x86)\Nightly\firefox.exe",
            os.path.expanduser(r"~\AppData\Local\Mozilla Firefox\firefox.exe"),
        ]
    elif system == "Darwin":  # macOS
        possible_paths = [
            "/Applications/Firefox Nightly.app/Contents/MacOS/firefox",
            "/Applications/Firefox.app/Contents/MacOS/firefox",
        ]
    else:  # Linux
        possible_paths = [
            "/usr/bin/firefox-nightly",
            "/usr/bin/firefox",
            os.path.expanduser("~/firefox-nightly/firefox"),
        ]
    
    for path in possible_paths:
        if os.path.exists(path):
            print(f"✓ Found Firefox at: {path}")
            return path
    
    print("⚠ Firefox Nightly not found in common locations.")
    print("Please set FIREFOX_NIGHTLY_PATH environment variable or provide path manually.")
    return None


class FirefoxBrowserHelper:
    """Helper class to interact with Firefox Nightly via Playwright."""
    
    def __init__(self, firefox_path=None, extension_path=None):
        """
        Initialize Firefox browser helper.
        
        Args:
            firefox_path: Path to Firefox Nightly executable (auto-detected if None)
            extension_path: Path to extension directory (defaults to ../manhwa-update-tracker)
        """
        self.firefox_path = firefox_path or find_firefox_nightly_path()
        
        # Default to manhwa-update-tracker extension (one directory up)
        if extension_path is None:
            extension_path = os.path.join(os.path.dirname(os.path.dirname(__file__)), "manhwa-update-tracker")
        self.extension_path = os.path.abspath(extension_path)
        
        if not os.path.exists(self.extension_path):
            print(f"⚠ Extension path not found: {self.extension_path}")
            self.extension_path = None
        else:
            print(f"✓ Extension found: {self.extension_path}")
        
        self.playwright = None
        self.browser = None
        self.context = None
        self.page = None
        
        print(f"\n🔧 Configuration:")
        print(f"   Firefox: {self.firefox_path}")
        print(f"   Extension: {self.extension_path}")
        print(f"   Note: Playwright creates a new profile (not your existing one)\n")
    
    def start(self, headless=False):
        """
        Start Firefox with the extension.
        
        Args:
            headless: Run in headless mode (default: False)
        """
        self.playwright = sync_playwright().start()
        
        launch_options = {
            "headless": headless,
            "firefox_user_prefs": {
                "devtools.chrome.enabled": True,
                "devtools.debugger.remote-enabled": True,
            }
        }
        
        if self.firefox_path:
            launch_options["executable_path"] = self.firefox_path
        
        print("🚀 Launching Firefox Nightly...")
        print("ℹ Note: This creates a temporary profile, not your existing one.")
        print("   For your real profile, use firefox_selenium_helper.py instead.")
        
        self.browser = self.playwright.firefox.launch(**launch_options)
        
        # Create context with extension
        context_options = {
            "viewport": {"width": 1920, "height": 1080},
        }
        
        # Load extension (Playwright supports this for Firefox)
        if self.extension_path:
            extension_path_abs = os.path.abspath(self.extension_path)
            context_options["extensions"] = [extension_path_abs]
        
        try:
            self.context = self.browser.new_context(**context_options)
            print("✓ Browser started successfully!")
            if self.extension_path:
                print("✓ Extension loaded!")
        except Exception as e:
            print(f"⚠ Extension loading issue: {e}")
            print("   Creating context without extension...")
            self.context = self.browser.new_context(viewport={"width": 1920, "height": 1080})
            if self.extension_path:
                print(f"   Load manually via: about:debugging")
                print(f"   Select: {os.path.join(self.extension_path, 'manifest.json')}")
        
        self.page = self.context.new_page()
        print("✓ Browser ready!\n")
        return self
    
    def open_page(self, url):
        """Open a URL in the browser."""
        print(f"🌐 Opening: {url}")
        self.page.goto(url)
        return self.page
    
    def wait_for_selector(self, selector, timeout=30000):
        """Wait for an element to appear."""
        return self.page.wait_for_selector(selector, timeout=timeout)
    
    def click(self, selector):
        """Click an element."""
        return self.page.click(selector)
    
    def fill(self, selector, text):
        """Fill an input field."""
        return self.page.fill(selector, text)
    
    def evaluate(self, script):
        """Execute JavaScript in the page."""
        return self.page.evaluate(script)
    
    def screenshot(self, path="screenshot.png"):
        """Take a screenshot."""
        self.page.screenshot(path=path)
        print(f"📸 Screenshot saved: {path}")
    
    def stop(self):
        """Stop the browser."""
        if self.context:
            self.context.close()
        if self.browser:
            self.browser.close()
        if self.playwright:
            self.playwright.stop()
        print("✓ Browser closed")


def main():
    """Example usage."""
    print("=" * 60)
    print("Firefox Nightly Browser Helper (Playwright)")
    print("=" * 60)
    
    try:
        helper = FirefoxBrowserHelper()
        helper.start(headless=False)
        
        # Example: Open a test page
        helper.open_page("https://example.com")
        
        # Keep browser open for manual interaction
        print("\n✅ Browser is ready for interaction!")
        print("   Press Enter to close...")
        input()
        
    except KeyboardInterrupt:
        print("\n⚠ Interrupted by user")
    except Exception as e:
        print(f"\n❌ Error: {e}")
        import traceback
        traceback.print_exc()
    finally:
        if 'helper' in locals():
            helper.stop()


if __name__ == "__main__":
    main()
