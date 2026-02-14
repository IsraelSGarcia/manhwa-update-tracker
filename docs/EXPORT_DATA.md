# How to Export Extension Data

## Method 1: Using the Options Page (Easiest)

1. **Open the extension's options page:**
   - Right-click the extension icon in your browser toolbar
   - Select "Options" or "Manage Extension" → "Options"
   - Or navigate to the options page from the extension popup

2. **Click the export button:**
   - Find the "Data Management" section
   - Click the button: **"Export All Data (History, Bookmarks, etc.)"**

3. **Wait for the export:**
   - A status message will show "Exporting all data (this may take a moment)..."
   - The browser will automatically download a JSON file
   - The filename will be: `manhwa-checker-full-export-YYYY-MM-DD.json`

4. **Check the results:**
   - The status message will show how many items were exported
   - The JSON file contains all your extension data

## Method 2: Using Browser Console

1. **Open the options page** (same as Method 1, step 1)

2. **Open browser console:**
   - Press `F12` or `Ctrl+Shift+I` (Windows/Linux)
   - Or `Cmd+Option+I` (Mac)
   - Click the "Console" tab

3. **Run the export command:**
   ```javascript
   exportExtensionData()
   ```

4. **With options** (optional):
   ```javascript
   // Export without browser history
   exportExtensionData({ includeHistory: false })

   // Export without bookmarks
   exportExtensionData({ includeBookmarks: false })

   // Limit history results (for faster export)
   exportExtensionData({ historyMaxResults: 500 })
   ```

## What Gets Exported

The export includes:

✅ **Extension Storage:**
- Manhwa list (all tracked series)
- Last check statistics
- Update results
- Custom history (if available)
- All other extension settings

✅ **Browser History:**
- All history items related to your tracked manhwa URLs
- Includes visits to chapter pages
- Limited to domains/URLs from your manhwa list

✅ **Bookmarks:**
- All bookmarks in your browser
- Useful for folder-based organization testing

## Export File Format

The exported JSON file has this structure:

```json
{
  "exportDate": "2024-01-19T14:30:00.000Z",
  "version": "2.0",
  "source": "extension",
  "metadata": {
    "browserInfo": "Mozilla/5.0...",
    "timestamp": 1705678200000
  },
  "data": {
    "extensionStorage": {
      "manhwaList": [...],
      "lastCheckStats": {...},
      "groupedCheckResults": {...},
      ...
    },
    "browserHistory": [...],
    "bookmarks": [...]
  }
}
```

## Troubleshooting

**Button doesn't work:**
1. **Open browser console** (F12) on the options page
2. **Look for console messages** - you should see `[OPTIONS]` messages when the page loads
3. **Click the button** - you should see `[OPTIONS] Export button clicked` in console
4. **Check for errors** - any red error messages will help identify the issue
5. **Try refreshing** the options page
6. **Rebuild the extension** - run `npm run build:extension` if you made code changes

**Export is slow:**
- Large history/bookmark data can take time
- Use `historyMaxResults` option to limit results
- Or export without history: `{ includeHistory: false }`

**Download doesn't start:**
- Check browser download settings
- Some browsers block automatic downloads
- Try the console method instead

**Missing data:**
- Check browser console for error messages
- Some data might not be available (e.g., history on mobile)
- The export will still include what's available

## Using the Exported Data

After exporting, you can:

1. **Import in website version:**
   - Open the website version
   - Click "Import Extension Data"
   - Select the exported JSON file

2. **Backup your data:**
   - Save the JSON file somewhere safe
   - Can be imported later if needed

3. **Share for testing:**
   - Use exported data to test features
   - Simulate real extension data in the website
