# MCP Browser Extension Setup Guide

This guide helps you configure MCP (Model Context Protocol) browser servers in Cursor so that Auto (the AI assistant) can control your Firefox Nightly browser directly with your real profile.

## What is MCP Browser Extension?

MCP Browser Extension servers (`cursor-browser-extension` and `cursor-ide-browser`) allow the AI assistant to:
- Navigate web pages
- Click buttons and fill forms
- Take screenshots
- Test your extension in your real browser
- Interact with web pages as you would

## Setup Steps

### Step 1: Enable MCP in Cursor

1. **Open Cursor Settings:**
   - Press `Ctrl+,` (Windows/Linux) or `Cmd+,` (Mac)
   - Or go to: File → Preferences → Settings

2. **Navigate to MCP Settings:**
   - Search for "MCP" in settings
   - Or go to: Features → MCP

3. **Enable MCP Browser Servers:**
   - Look for `cursor-browser-extension` or `cursor-ide-browser`
   - Enable the server(s)

### Step 2: Configure Browser Connection

The MCP server needs to connect to your Firefox Nightly. There are two approaches:

#### Option A: Remote Debugging (Recommended for Existing Browser)

1. **Start Firefox Nightly with Remote Debugging:**
   ```bash
   # Windows
   firefox-nightly --start-debugger-server=6000
   
   # Or with specific profile
   firefox-nightly -P "your-profile-name" --start-debugger-server=6000
   ```

   **Or use the provided batch file:**
   ```bash
   start_firefox_nightly_debug.bat
   ```

2. **Configure MCP Server:**
   - In Cursor MCP settings, add a server configuration
   - Set connection type: `remote` or `cdp`
   - Set port: `6000` (or your chosen port)
   - Set browser: `firefox` or `firefox-nightly`

#### Option B: Browser Path (For Auto-Launch)

1. **Find Firefox Nightly Path:**
   - Windows: `C:\Users\<YourUsername>\AppData\Local\Nightly\firefox.exe`
   - Or check: `about:support` in Firefox → Application Basics → Executable Path

2. **Find Your Profile Path:**
   - Open Firefox Nightly
   - Go to: `about:profiles`
   - Copy the "Root Directory" path of your profile

3. **Configure MCP Server:**
   - In Cursor MCP settings, create/edit server config
   - Add settings like:
     ```json
     {
       "name": "firefox-nightly",
       "type": "browser",
       "executable": "C:\\Users\\YourUsername\\AppData\\Local\\Nightly\\firefox.exe",
       "profile": "C:\\Users\\YourUsername\\AppData\\Roaming\\Mozilla\\Firefox\\Profiles\\xxxxx.default-nightly",
       "port": 6000
     }
     ```

### Step 3: Configuration File Location

MCP settings in Cursor are typically stored in:

- **Windows:** `%APPDATA%\Cursor\User\globalStorage\mcp.json`
- **Mac:** `~/Library/Application Support/Cursor/User/globalStorage/mcp.json`
- **Linux:** `~/.config/Cursor/User/globalStorage/mcp.json`

You can also configure via:
- Cursor Settings UI (preferred)
- Or manually edit the config file (if needed)

### Step 4: Example MCP Configuration

Here's an example configuration for Firefox Nightly:

```json
{
  "mcpServers": {
    "cursor-browser-extension": {
      "enabled": true,
      "browser": {
        "type": "firefox",
        "executable": "C:\\Users\\Israel\\AppData\\Local\\Nightly\\firefox.exe",
        "profile": "C:\\Users\\Israel\\AppData\\Roaming\\Mozilla\\Firefox\\Profiles\\xxxxx.default-nightly",
        "headless": false,
        "remoteDebuggingPort": 6000
      },
      "extension": {
        "path": "C:\\Users\\Israel\\Desktop\\Projects\\manhwa-checker\\manhwa-update-tracker"
      }
    }
  }
}
```

**For your specific setup, update these paths:**
- Replace `xxxxx.default-nightly` with your actual profile folder name
- Update the extension path if needed (should point to `manhwa-update-tracker` folder)

### Step 5: Finding Your Profile Path (Quick Guide)

1. Open Firefox Nightly
2. Go to `about:profiles` in the address bar
3. Look for your active profile
4. Copy the "Root Directory" path
5. Use this path in your MCP configuration

Example path format:
```
C:\Users\Israel\AppData\Roaming\Mozilla\Firefox\Profiles\abc123def.default-nightly
```

### Step 6: Test the Connection

1. **Restart Cursor** after configuring MCP

2. **Ask Auto to use the browser:**
   ```
   "Can you open Firefox and test my extension?"
   "Navigate to a manhwa site and test the extension"
   ```

3. **Verify it works:**
   - Auto should be able to open Firefox
   - Navigate to pages
   - Interact with your extension
   - Take screenshots
   - Fill forms and click buttons

## Troubleshooting

### MCP Server Not Available

- **Check Cursor Version:** MCP support requires a recent version of Cursor
- **Check Settings:** Ensure MCP is enabled in Cursor settings
- **Check Server Status:** Look for MCP server status in Cursor's status bar
- **Update Cursor:** Make sure you're running the latest version

### Browser Won't Connect

- **Verify Firefox Path:** Make sure the path is correct and Firefox Nightly exists
  ```bash
  # Test if Firefox exists
  "C:\Users\Israel\AppData\Local\Nightly\firefox.exe" --version
  ```
- **Check Profile Path:** Ensure the profile path is correct (from `about:profiles`)
- **Try Remote Debugging:** Start Firefox manually with `--start-debugger-server=6000` first
- **Check Permissions:** Make sure Cursor has permission to access Firefox

### Extension Not Loading

- **Check Extension Path:** Verify the path to `manhwa-update-tracker` folder
- **Check manifest.json:** Ensure it exists in the extension folder
- **Manual Load:** Auto can load it via `about:debugging` if automatic loading fails
- **Extension ID:** May need to get extension ID and use it in configuration

### Firewall/Port Issues

- **Windows Firewall:** May block remote debugging port
- **Port Conflict:** Try a different port if 6000 is in use (e.g., 6001, 6002)
- **Add Exception:** Allow Firefox through Windows Firewall if needed
- **Antivirus:** Some antivirus software may interfere

### Profile Locked

- **Close Firefox:** Make sure Firefox Nightly is completely closed
- **Check Processes:** Ensure no Firefox processes are running
- **Profile in Use:** Only one Firefox instance can use a profile at a time

## Alternative: Using Selenium Script

If MCP setup is complex or not working, you can use the `firefox_selenium_helper.py` script from this folder:

```python
import sys
import os
sys.path.insert(0, os.path.dirname(__file__))

from firefox_selenium_helper import FirefoxSeleniumHelper

# Auto-detect everything
helper = FirefoxSeleniumHelper()

# Start with your existing profile
helper.start(headless=False, load_extension=True)

# Open a page
helper.open_page("https://example.com")

# Interact with the browser
helper.click("button#submit")
helper.fill("input#name", "Test User")

# Take screenshot
helper.screenshot("test.png")

# Close when done
helper.stop()
```

This gives you programmatic control over Firefox with your real profile and can be called from scripts or Python code.

## Advanced Configuration

### Custom Profile Selection

If you have multiple Firefox profiles:

1. List profiles:
   ```bash
   firefox-nightly -P
   ```

2. Use specific profile in configuration:
   ```json
   "profile": "C:\\Users\\Israel\\AppData\\Roaming\\Mozilla\\Firefox\\Profiles\\specific-profile"
   ```

### Launch Script for Remote Debugging

The included `start_firefox_nightly_debug.bat` file can be run to start Firefox with remote debugging. Update the path in the batch file if needed.

### Extension Auto-Loading

To automatically load your extension:

1. Install it permanently in Firefox Nightly first via `about:debugging`
2. Then it will be available in your profile
3. MCP can use the installed extension

## Next Steps

Once configured:

1. **Test Basic Navigation:**
   ```
   "Open Firefox and navigate to example.com"
   ```

2. **Test Extension:**
   ```
   "Open Firefox, load my extension, and test the update checker"
   ```

3. **Test Manhwa Sites:**
   ```
   "Navigate to a manhwa site and test chapter parsing"
   ```

4. **Debug Issues:**
   ```
   "Take a screenshot of the extension popup"
   "Check the console for errors"
   ```

## References

- [Cursor MCP Documentation](https://cursor.sh/docs)
- [Firefox Remote Debugging](https://firefox-source-docs.mozilla.org/devtools-user/remote_debugging/)
- [Selenium Firefox Setup](https://selenium-python.readthedocs.io/getting-started.html#using-selenium-with-firefox)
- [Firefox Profiles Documentation](https://support.mozilla.org/en-US/kb/profile-manager-create-and-remove-firefox-profiles)

## Support

If you encounter issues:
1. Check Cursor logs (Help → Toggle Developer Tools → Console)
2. Check Firefox console (F12 → Console tab)
3. Verify all paths are correct
4. Try the Selenium alternative approach
5. Check MCP server status in Cursor's status bar
