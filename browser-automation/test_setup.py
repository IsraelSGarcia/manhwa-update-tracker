"""
Test script to verify browser automation setup is working correctly
"""
import sys
import os

# Set UTF-8 encoding for Windows console
if sys.platform == "win32":
    try:
        sys.stdout.reconfigure(encoding='utf-8')
    except:
        pass

print("=" * 60)
print("Browser Automation Setup Verification")
print("=" * 60)
print()

# Test 1: Imports
print("[1/5] Testing imports...")
try:
    from firefox_selenium_helper import FirefoxSeleniumHelper
    from firefox_browser_helper import FirefoxBrowserHelper
    from example_usage import main as example_main
    print("  ✓ All modules import successfully")
except ImportError as e:
    print(f"  ✗ Import error: {e}")
    sys.exit(1)

# Test 2: Dependencies
print("\n[2/5] Checking dependencies...")
try:
    import selenium
    from selenium import webdriver
    print(f"  ✓ Selenium {selenium.__version__} installed")
except ImportError:
    print("  ✗ Selenium not installed")
    sys.exit(1)

try:
    import playwright
    try:
        from playwright import __version__ as pw_version
        print(f"  ✓ Playwright {pw_version} installed")
    except:
        print("  ✓ Playwright installed")
except ImportError:
    print("  ✗ Playwright not installed")
    sys.exit(1)

try:
    from webdriver_manager.firefox import GeckoDriverManager
    print("  ✓ webdriver-manager installed")
except ImportError:
    print("  ⚠ webdriver-manager not installed (geckodriver may need manual setup)")

# Test 3: Extension path
print("\n[3/5] Checking extension path...")
try:
    helper = FirefoxSeleniumHelper()
    if helper.extension_path and os.path.exists(helper.extension_path):
        manifest_path = os.path.join(helper.extension_path, "manifest.json")
        if os.path.exists(manifest_path):
            print(f"  ✓ Extension found at: {helper.extension_path}")
            print(f"  ✓ manifest.json exists")
        else:
            print(f"  ⚠ Extension folder found but manifest.json missing")
    else:
        print(f"  ⚠ Extension path not found (will need manual configuration)")
except Exception as e:
    print(f"  ⚠ Could not check extension: {e}")

# Test 4: Firefox detection
print("\n[4/5] Testing Firefox detection...")
try:
    from firefox_selenium_helper import find_firefox_nightly_path, find_firefox_profile_path
    
    firefox_path = find_firefox_nightly_path()
    if firefox_path:
        print(f"  ✓ Firefox Nightly found: {firefox_path}")
    else:
        print("  ⚠ Firefox Nightly not auto-detected (will need manual path)")
    
    profile_path = find_firefox_profile_path()
    if profile_path:
        print(f"  ✓ Firefox profile found: {profile_path}")
    else:
        print("  ⚠ Firefox profile not auto-detected (will need manual path)")
except Exception as e:
    print(f"  ⚠ Detection test failed: {e}")

# Test 5: Script structure
print("\n[5/5] Verifying script structure...")
files_to_check = [
    "firefox_selenium_helper.py",
    "firefox_browser_helper.py",
    "example_usage.py",
    "requirements.txt",
    "README.md",
    "QUICK_START.md",
    "MCP_BROWSER_SETUP.md",
]

all_exist = True
for file in files_to_check:
    if os.path.exists(file):
        print(f"  ✓ {file}")
    else:
        print(f"  ✗ {file} missing")
        all_exist = False

print("\n" + "=" * 60)
if all_exist:
    print("✓ All setup tests passed!")
    print("\nYou can now:")
    print("  1. Run: python firefox_selenium_helper.py")
    print("  2. Run: python example_usage.py")
    print("  3. Configure MCP (see MCP_BROWSER_SETUP.md)")
else:
    print("⚠ Some files are missing. Please check the setup.")
print("=" * 60)
