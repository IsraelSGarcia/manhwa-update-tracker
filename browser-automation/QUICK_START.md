# Quick Start Guide

Get up and running with Firefox Nightly browser automation in 5 minutes!

## Prerequisites

- Firefox Nightly installed
- Python 3.7+
- Your manhwa-checker extension (in the parent directory)

## Installation (2 minutes)

### Step 1: Navigate to This Folder
```bash
cd browser-automation
```

### Step 2: Install Python Dependencies
```bash
pip install -r requirements.txt
```

### Step 3: Install Browser Drivers

**Option A: Automatic (Recommended)**
```bash
pip install webdriver-manager
```

**Option B: Manual geckodriver**
1. Download from: https://github.com/mozilla/geckodriver/releases
2. Extract `geckodriver.exe` to this folder or PATH

**Option C: Playwright (Alternative)**
```bash
playwright install firefox
```

## Usage

### Method 1: Selenium (Uses Your Real Profile) ⭐ Recommended

```bash
python firefox_selenium_helper.py
```

This will:
- ✓ Auto-detect Firefox Nightly
- ✓ Find your profile (with bookmarks, history, etc.)
- ✓ Launch browser with your real data
- ✓ Provide instructions to load extension

### Method 2: Playwright (Clean Testing Environment)

```bash
python firefox_browser_helper.py
```

This creates a clean profile for testing.

### Method 3: Interactive Examples

```bash
python example_usage.py
```

Choose from:
1. Basic Usage
2. With Extension
3. Manhwa Site Interaction
4. Extension Testing
5. Custom Configuration

## Using in Your Code

### Selenium Example

```python
import sys
import os
sys.path.insert(0, os.path.dirname(__file__))

from firefox_selenium_helper import FirefoxSeleniumHelper

# Auto-detect everything
helper = FirefoxSeleniumHelper()

# Start browser with your profile
helper.start(headless=False)

# Open a page
helper.open_page("https://example.com")

# Interact with elements
helper.click("button#submit")
helper.fill("input#name", "Test User")

# Take screenshot
helper.screenshot("page.png")

# Close browser
helper.stop()
```

### Manual Configuration

If auto-detection doesn't work:

```python
from firefox_selenium_helper import FirefoxSeleniumHelper

helper = FirefoxSeleniumHelper(
    firefox_path=r"C:\Users\Israel\AppData\Local\Nightly\firefox.exe",
    profile_path=r"C:\Users\Israel\AppData\Roaming\Mozilla\Firefox\Profiles\xxxxx.default-nightly",
    extension_path=r"..\manhwa-update-tracker"
)

helper.start()
helper.open_page("https://example.com")
helper.stop()
```

## Finding Your Profile Path

1. Open Firefox Nightly
2. Type `about:profiles` in address bar
3. Copy the "Root Directory" path from your active profile

Example:
```
C:\Users\Israel\AppData\Roaming\Mozilla\Firefox\Profiles\abc123def.default-nightly
```

## Loading Your Extension

After starting the browser:

1. Navigate to: `about:debugging#/runtime/this-firefox`
2. Click "Load Temporary Add-on..."
3. Select: `..\manhwa-update-tracker\manifest.json`

The extension will now be loaded!

## Testing Your Extension

```python
from firefox_selenium_helper import FirefoxSeleniumHelper

helper = FirefoxSeleniumHelper()
helper.start()

# Navigate to a manhwa site
helper.open_page("https://your-manhwa-site.com/series/example")

# Open extension popup (if you have the extension ID)
# helper.open_page("moz-extension://EXTENSION_ID/popup.html")

# Interact with the page
helper.screenshot("manhwa-page.png")
helper.stop()
```

## MCP Setup (For AI Assistant)

Want Auto to control your browser? See `MCP_BROWSER_SETUP.md` for detailed instructions.

Quick version:
1. Open Cursor Settings → Features → MCP
2. Enable `cursor-browser-extension`
3. Configure Firefox Nightly path and profile
4. Restart Cursor
5. Ask Auto: "Can you open Firefox and test my extension?"

## Troubleshooting

### Firefox not found
- Manually specify path: `FirefoxSeleniumHelper(firefox_path="C:/path/to/firefox.exe")`

### Profile not found
- Get path from `about:profiles` and specify it
- Or use: `FirefoxSeleniumHelper(profile_path="C:/path/to/profile")`

### geckodriver not found
```bash
pip install webdriver-manager
```
This will auto-download geckodriver.

### Extension not loading
- Load manually via `about:debugging`
- Make sure manifest.json exists
- Check Firefox console for errors (F12)

### Permission errors
- Run as administrator if needed
- Check Windows Firewall settings
- Ensure Firefox isn't already running

## Next Steps

- Read `MCP_BROWSER_SETUP.md` for AI assistant integration
- Read `README.md` for detailed documentation
- Check `firefox_selenium_helper.py` for all available methods
- Run `example_usage.py` for interactive examples

## Common Tasks

### Test Extension Update Checker
```python
helper = FirefoxSeleniumHelper()
helper.start()
helper.open_page("about:debugging#/runtime/this-firefox")
# Load extension, then navigate to extension popup
# Click "Quick Check All" button
helper.screenshot("update-check-results.png")
helper.stop()
```

### Navigate to Manhwa Site
```python
helper.open_page("https://bato.to/series/12345")
helper.wait_for_element(".chapter-list")
helper.screenshot("chapters.png")
```

### Fill Extension Options Form
```python
# Navigate to extension options page
helper.open_page("moz-extension://EXTENSION_ID/options.html")
helper.fill("#manhwa-url", "https://example.com/series")
helper.fill("#manhwa-title", "My Manhwa")
helper.click("#save-button")
```

Happy automating! 🚀
