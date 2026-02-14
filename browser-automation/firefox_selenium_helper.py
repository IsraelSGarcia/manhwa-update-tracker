"""
Firefox Nightly Browser Helper using Selenium/geckodriver
Connects to Firefox Nightly with your EXISTING profile and loads your extension.
This preserves all your bookmarks, history, and extension data.
"""
import os
import sys

# Use UTF-8 on Windows so checkmarks and symbols print correctly
if sys.platform == "win32":
    try:
        sys.stdout.reconfigure(encoding="utf-8")
        sys.stderr.reconfigure(encoding="utf-8")
    except Exception:
        pass
from pathlib import Path
from selenium import webdriver
from selenium.webdriver.firefox.service import Service
from selenium.webdriver.firefox.options import Options
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC
import platform
import subprocess
import time


def find_firefox_nightly_path():
    """Find Firefox Nightly installation path based on OS."""
    system = platform.system()
    
    if system == "Windows":
        possible_paths = [
            os.path.expanduser(r"~\AppData\Local\Nightly\firefox.exe"),
            r"C:\Program Files\Nightly\firefox.exe",
            r"C:\Program Files (x86)\Nightly\firefox.exe",
            os.path.expanduser(r"~\AppData\Local\Mozilla Firefox\firefox.exe"),
            r"C:\Program Files\Mozilla Firefox\firefox.exe",
            r"C:\Program Files (x86)\Mozilla Firefox\firefox.exe",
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
    return None


def find_firefox_profile_path(profile_name=None):
    """Find Firefox profile directory.
    
    Args:
        profile_name: Specific profile name to look for (e.g., 'default-nightly')
                     If None, tries to find default profiles.
    """
    system = platform.system()
    
    if system == "Windows":
        profile_base = os.path.expanduser(r"~\AppData\Roaming\Mozilla\Firefox\Profiles")
    elif system == "Darwin":  # macOS
        profile_base = os.path.expanduser("~/Library/Application Support/Firefox/Profiles")
    else:  # Linux
        profile_base = os.path.expanduser("~/.mozilla/firefox")
    
    if not os.path.exists(profile_base):
        print(f"⚠ Profile directory not found: {profile_base}")
        return None
    
    profiles = [d for d in os.listdir(profile_base) if os.path.isdir(os.path.join(profile_base, d))]
    
    if not profiles:
        print("⚠ No profiles found")
        return None
    
    # If specific profile name requested
    if profile_name:
        matching = [p for p in profiles if profile_name in p.lower()]
        if matching:
            profile_path = os.path.join(profile_base, matching[0])
            print(f"✓ Found requested profile: {profile_path}")
            return profile_path
    
    # Try to find default profile (nightly preferred, then release)
    for pattern in ["default-nightly", "default-release", "default"]:
        matching = [p for p in profiles if pattern in p.lower()]
        if matching:
            profile_path = os.path.join(profile_base, matching[0])
            print(f"✓ Found profile: {profile_path}")
            return profile_path
    
    # Use first profile found
    profile_path = os.path.join(profile_base, profiles[0])
    print(f"✓ Using profile: {profile_path}")
    return profile_path


def find_geckodriver_path():
    """Find geckodriver executable."""
    system = platform.system()
    
    # Check if geckodriver is in PATH
    try:
        result = subprocess.run(["geckodriver", "--version"], 
                              capture_output=True, text=True, timeout=2)
        if result.returncode == 0:
            print("✓ Found geckodriver in PATH")
            return "geckodriver"
    except (FileNotFoundError, subprocess.TimeoutExpired):
        pass
    
    # Check common installation locations
    if system == "Windows":
        possible_paths = [
            os.path.expanduser(r"~\AppData\Local\geckodriver\geckodriver.exe"),
            r"C:\Program Files\geckodriver\geckodriver.exe",
            "geckodriver.exe",  # Current directory
        ]
    elif system == "Darwin":  # macOS
        possible_paths = [
            "/usr/local/bin/geckodriver",
            "/opt/homebrew/bin/geckodriver",
            os.path.expanduser("~/bin/geckodriver"),
        ]
    else:  # Linux
        possible_paths = [
            "/usr/local/bin/geckodriver",
            "/usr/bin/geckodriver",
            os.path.expanduser("~/bin/geckodriver"),
        ]
    
    for path in possible_paths:
        if os.path.exists(path):
            print(f"✓ Found geckodriver at: {path}")
            return path
    
    print("⚠ geckodriver not found!")
    print("   Download from: https://github.com/mozilla/geckodriver/releases")
    print("   Or install via: pip install webdriver-manager")
    return None


class FirefoxSeleniumHelper:
    """Helper class to interact with Firefox Nightly via Selenium."""
    
    def __init__(self, firefox_path=None, profile_path=None, extension_path=None, geckodriver_path=None):
        """
        Initialize Firefox browser helper.
        
        Args:
            firefox_path: Path to Firefox Nightly executable (auto-detected if None)
            profile_path: Path to Firefox profile directory (auto-detected if None)
            extension_path: Path to extension directory (defaults to ../manhwa-update-tracker)
            geckodriver_path: Path to geckodriver (auto-detected if None)
        """
        self.firefox_path = firefox_path or find_firefox_nightly_path()
        self.profile_path = profile_path or find_firefox_profile_path()
        self.geckodriver_path = geckodriver_path or find_geckodriver_path()
        
        # Default to manhwa-update-tracker extension (one directory up)
        if extension_path is None:
            extension_path = os.path.join(os.path.dirname(os.path.dirname(__file__)), "manhwa-update-tracker")
        self.extension_path = os.path.abspath(extension_path)
        
        if not os.path.exists(self.extension_path):
            print(f"⚠ Extension path not found: {self.extension_path}")
            print("   Extension won't be loaded automatically")
            self.extension_path = None
        else:
            print(f"✓ Extension found: {self.extension_path}")
        
        self.driver = None
        
        print(f"\n🔧 Configuration:")
        print(f"   Firefox: {self.firefox_path}")
        print(f"   Profile: {self.profile_path}")
        print(f"   Extension: {self.extension_path}")
        print(f"   geckodriver: {self.geckodriver_path}\n")
    
    def start(self, headless=False, load_extension=True):
        """
        Start Firefox with the specified profile and extension.
        
        Args:
            headless: Run in headless mode (default: False)
            load_extension: Load the extension (default: True)
        """
        if not self.firefox_path:
            raise FileNotFoundError("Firefox executable not found. Please specify firefox_path.")
        
        if not self.profile_path:
            raise FileNotFoundError("Firefox profile not found. Please specify profile_path.")
        
        # Configure Firefox options
        options = Options()
        options.binary_location = self.firefox_path
        
        # Use existing profile in-place (no cloning) via moz:firefoxOptions.
        # This preserves bookmarks, history, and extension data in your real profile.
        if self.profile_path:
            options.set_capability("moz:firefoxOptions", {
                "args": ["-profile", self.profile_path],
                "prefs": {"extensions.experiments.enabled": True},
            })
        
        # Load extension if provided
        if load_extension and self.extension_path:
            # For Firefox, we need to install the extension via the profile
            # The extension will be loaded if it's already in the profile,
            # or we can load it manually after starting
            
            # Note: For loading a new extension, Firefox typically requires:
            # 1. The extension to be signed (or running in dev mode)
            # 2. Loading it via about:debugging
            # 3. Or installing it before starting Selenium
            
            # If extension is already in profile, it will load automatically
            print("ℹ Note: Extension loading via Selenium requires the extension")
            print("   to be installed in the profile first, or loaded via about:debugging")
        
        if headless:
            options.add_argument("--headless")
        
        # Create service for geckodriver
        service = None
        if self.geckodriver_path:
            service = Service(self.geckodriver_path)
        else:
            print("⚠ geckodriver path not specified, using default")
            # Try to use webdriver-manager if available
            try:
                from webdriver_manager.firefox import GeckoDriverManager
                service = Service(GeckoDriverManager().install())
                print("✓ Installed geckodriver via webdriver-manager")
            except ImportError:
                print("   Install webdriver-manager: pip install webdriver-manager")
                service = Service()  # Will try to find in PATH
        
        print("🚀 Launching Firefox Nightly with your profile...")
        try:
            self.driver = webdriver.Firefox(service=service, options=options)
            print("✓ Browser started successfully!")
            
            # If extension isn't loaded, provide instructions
            if load_extension and self.extension_path:
                print("\n📦 To load extension:")
                print("   1. Open: about:debugging#/runtime/this-firefox")
                print(f"   2. Click 'Load Temporary Add-on...'")
                print(f"   3. Select: {os.path.join(self.extension_path, 'manifest.json')}")
            
            return self
        except Exception as e:
            print(f"❌ Error starting Firefox: {e}")
            raise
    
    def connect_to_existing(self, debugger_port=9222):
        """
        Connect to an already running Firefox instance with remote debugging enabled.

        Note: Not fully implemented. Selenium/geckodriver typically start a new
        Firefox process; attaching to an existing one requires CDP/Marionette and
        is not supported by this helper. This method falls back to start() so you
        still get a working browser with your profile.

        To start Firefox with remote debugging manually:
            firefox --start-debugger-server=6000

        Args:
            debugger_port: Port where Firefox remote debugger would be running (unused)
        """
        print("⚠ connect_to_existing() is not implemented: Selenium cannot attach to")
        print("   an already-running Firefox. Falling back to start() with your profile...")
        return self.start(headless=False)
    
    def open_page(self, url):
        """Open a URL in the browser."""
        print(f"🌐 Opening: {url}")
        self.driver.get(url)
        return self.driver
    
    def wait_for_element(self, selector, by=By.CSS_SELECTOR, timeout=30):
        """Wait for an element to appear."""
        wait = WebDriverWait(self.driver, timeout)
        return wait.until(EC.presence_of_element_located((by, selector)))
    
    def click(self, selector, by=By.CSS_SELECTOR):
        """Click an element."""
        element = self.wait_for_element(selector, by)
        element.click()
        return element
    
    def fill(self, selector, text, by=By.CSS_SELECTOR):
        """Fill an input field."""
        element = self.wait_for_element(selector, by)
        element.clear()
        element.send_keys(text)
        return element
    
    def execute_script(self, script):
        """Execute JavaScript in the page."""
        return self.driver.execute_script(script)
    
    def screenshot(self, path="screenshot.png"):
        """Take a screenshot."""
        self.driver.save_screenshot(path)
        print(f"📸 Screenshot saved: {path}")
    
    def get_extension_id(self):
        """Get the extension ID (if extension is loaded)."""
        # Navigate to about:debugging
        self.driver.get("about:debugging#/runtime/this-firefox")
        time.sleep(2)  # Wait for page to load
        
        # Try to find extension in page
        try:
            # This would need to parse the debugging page
            # For now, return None and let user check manually
            print("ℹ Check about:debugging to find extension ID")
            return None
        except:
            return None
    
    def stop(self):
        """Stop the browser."""
        if self.driver:
            self.driver.quit()
            print("✓ Browser closed")


def get_project_website_url():
    """URL for the Manhwa Checker website (works without dev server)."""
    website_index = os.path.join(os.path.dirname(os.path.dirname(__file__)), "website", "index.html")
    path = os.path.abspath(website_index)
    return "file:///" + path.replace("\\", "/")


def main():
    """Example usage."""
    print("=" * 60)
    print("Firefox Nightly Selenium Helper")
    print("=" * 60)
    
    try:
        # Auto-detect everything
        helper = FirefoxSeleniumHelper()
        
        # Start with your existing profile
        helper.start(headless=False, load_extension=True)
        
        # Open our project website (Manhwa Checker - Website Version)
        website_url = get_project_website_url()
        print(f"Opening project website: {website_url}")
        helper.open_page(website_url)
        
        # Keep browser open for manual interaction
        print("\n✅ Browser is ready with your profile!")
        print("   Your bookmarks, history, and settings are available.")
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
