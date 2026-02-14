# Browser Automation Setup for Manhwa Checker

This directory contains tools and scripts to automate Firefox Nightly for testing and using your Manhwa Update Tracker extension.

## 📁 Files Overview

### Core Scripts

- **`firefox_selenium_helper.py`** ⭐ **Recommended**
  - Uses Selenium/geckodriver
  - **Uses your existing Firefox profile in-place** (no cloning)—bookmarks, history, and extension data are preserved
  - Auto-detects Firefox (Nightly or release) and geckodriver (or installs via webdriver-manager)
  - Best for real-world testing with your actual data
  - Note: `connect_to_existing()` is not implemented; it falls back to starting a new browser with your profile

- **`firefox_browser_helper.py`**
  - Uses Playwright
  - Creates a clean testing profile
  - Good for isolated testing
  - Does NOT use your existing profile

### Configuration & Setup

- **`requirements.txt`**
  - Python dependencies (Selenium, Playwright, webdriver-manager)

- **`MCP_BROWSER_SETUP.md`**
  - Complete guide for configuring MCP browser servers in Cursor
  - Allows AI assistant (Auto) to control your browser directly
  - Step-by-step instructions with troubleshooting

- **`QUICK_START.md`**
  - Quick 5-minute setup guide
  - Essential commands and examples

- **`start_firefox_nightly_debug.bat`**
  - Windows batch script to start Firefox Nightly with remote debugging
  - Required for MCP browser extension connection

### Examples

- **`example_usage.py`**
  - Interactive menu with multiple examples
  - Demonstrates various use cases
  - Good starting point for learning

## 🚀 Quick Start

### Option 1: Selenium (Your Real Profile) ⭐

```bash
# Navigate to this folder
cd browser-automation

# Install dependencies
pip install -r requirements.txt

# Run the helper
python firefox_selenium_helper.py
```

This will:
- ✓ Auto-detect Firefox Nightly
- ✓ Find your profile (bookmarks, history included!)
- ✓ Launch browser with your real data
- ✓ Guide you to load extension

### Option 2: Playwright (Clean Testing)

```bash
# Install Playwright
pip install -r requirements.txt
playwright install firefox

# Run the helper
python firefox_browser_helper.py
```

### Option 3: MCP Browser Extension (AI Assistant)

See `MCP_BROWSER_SETUP.md` for detailed setup.

Quick steps:
1. Configure MCP in Cursor Settings
2. Set Firefox Nightly path and profile
3. Ask Auto: "Can you open Firefox and test my extension?"

## 📖 Detailed Guides

### For Your Real Profile → Use Selenium

**Best for:**
- Testing with your actual bookmarks
- Using your browser history
- Testing with your extension data
- Real-world scenarios

**See:** `firefox_selenium_helper.py` and examples in `example_usage.py`

### For Clean Testing → Use Playwright

**Best for:**
- Isolated testing
- CI/CD pipelines
- Automated testing without interference
- Clean slate every time

**See:** `firefox_browser_helper.py`

### For AI Assistant → Use MCP

**Best for:**
- Having Auto test your extension
- Interactive debugging
- AI-powered browser automation
- Hands-free testing

**See:** `MCP_BROWSER_SETUP.md`

## 💻 Code Examples

### Basic Selenium Usage

```python
import sys
import os
sys.path.insert(0, os.path.dirname(__file__))

from firefox_selenium_helper import FirefoxSeleniumHelper

helper = FirefoxSeleniumHelper()
helper.start(headless=False)
helper.open_page("https://example.com")
helper.screenshot("page.png")
helper.stop()
```

### With Extension

```python
helper = FirefoxSeleniumHelper()
helper.start()

# Load extension via about:debugging
helper.open_page("about:debugging#/runtime/this-firefox")
# Manually load extension, then:
extension_id = "your-extension-id"
helper.open_page(f"moz-extension://{extension_id}/popup.html")
helper.click("button#quick-check-all")
helper.stop()
```

### Interactive Examples

Run the interactive examples:
```bash
python example_usage.py
```

Choose from:
1. Basic Usage
2. With Extension
3. Manhwa Site Interaction
4. Extension Testing
5. Custom Configuration

## 🔧 Finding Your Profile Path

1. Open Firefox Nightly
2. Type `about:profiles` in address bar
3. Copy the "Root Directory" path

Example path:
```
C:\Users\Israel\AppData\Roaming\Mozilla\Firefox\Profiles\abc123def.default-nightly
```

## 📋 Requirements

### Python Packages
- `selenium==4.15.2`
- `webdriver-manager==4.0.1` (auto-installs geckodriver)
- `playwright==1.40.0` (optional, for Playwright approach)

### Browser Drivers
- **geckodriver** (for Selenium)
  - Auto-installed via `webdriver-manager`
  - Or download manually: https://github.com/mozilla/geckodriver/releases
- **Firefox** (via Playwright)
  - Installed via `playwright install firefox`

### Browser
- Firefox Nightly installed
- Your profile set up
- Extension ready to load (in parent directory: `../manhwa-update-tracker`)

## 🐛 Troubleshooting

### Firefox Not Found
```python
# Specify path manually
helper = FirefoxSeleniumHelper(
    firefox_path=r"C:\Users\Israel\AppData\Local\Nightly\firefox.exe"
)
```

### Profile Not Found
```python
# Specify profile manually
helper = FirefoxSeleniumHelper(
    profile_path=r"C:\Users\Israel\AppData\Roaming\Mozilla\Firefox\Profiles\xxxxx.default-nightly"
)
```

### geckodriver Not Found
```bash
# Auto-install (recommended)
pip install webdriver-manager

# Or download manually and add to PATH
```

### Extension Not Loading
1. Load via `about:debugging#/runtime/this-firefox`
2. Click "Load Temporary Add-on..."
3. Select `..\manhwa-update-tracker\manifest.json`

### Profile Locked
- Close all Firefox instances
- Check Task Manager for firefox.exe processes
- Only one instance can use a profile at a time

## 📚 Further Reading

- **Quick Setup:** `QUICK_START.md`
- **MCP Configuration:** `MCP_BROWSER_SETUP.md`
- **Selenium Docs:** https://selenium-python.readthedocs.io/
- **Playwright Docs:** https://playwright.dev/python/
- **Firefox Profiles:** https://support.mozilla.org/en-US/kb/profile-manager

## 🎯 Use Cases

### Testing Extension Functionality
```python
# Open extension, click "Quick Check All", verify results
helper = FirefoxSeleniumHelper()
helper.start()
helper.open_page("moz-extension://EXTENSION_ID/popup.html")
helper.click("button#quick-check-all")
helper.screenshot("results.png")
helper.stop()
```

### Testing Manhwa Sites
```python
# Navigate to manhwa site, test chapter parsing
helper.open_page("https://bato.to/series/12345")
helper.wait_for_element(".chapter-list")
helper.screenshot("chapters.png")
```

### Automated Testing
```python
# Run checks automatically
helper.start(headless=True)  # No UI
# ... perform checks ...
helper.stop()
```

## 🤝 Integration with Main Project

These scripts complement your main extension:
- Test extension functionality
- Debug parsing issues
- Verify site compatibility
- Automate update checks
- Generate test reports

## 📝 Notes

- **Selenium** is better for using your real profile
- **Playwright** is better for clean, isolated testing
- **MCP** is best for AI assistant integration
- All approaches can load your extension
- Extension must be loaded manually via `about:debugging` with Selenium
- Playwright can auto-load extensions (but uses new profile)
- Extension path defaults to `../manhwa-update-tracker` (parent directory)

## ✅ Checklist

- [ ] Installed Python dependencies
- [ ] Installed geckodriver (or webdriver-manager)
- [ ] Found Firefox Nightly path
- [ ] Found your profile path
- [ ] Tested basic script
- [ ] Loaded extension successfully
- [ ] (Optional) Configured MCP for AI assistant

Happy automating! 🚀
