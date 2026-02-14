# Usage Guide

> **See [EXPORT_DATA.md](EXPORT_DATA.md) for detailed instructions on exporting extension data.**

## Quick Export Guide

### Method 1: Using the Options Page Button (Recommended)

1. Open the extension's **Options** page
2. Click **"Export All Data (History, Bookmarks, etc.)"** button
3. Wait for the download - a JSON file will be created automatically

### Method 2: Using Browser Console

1. Open the extension's **Options** page
2. Open browser console (`F12`)
3. Run: `exportExtensionData()`
4. A JSON file will be downloaded

### What Gets Exported

- ✅ **Extension Storage**: All extension data (manhwa list, check stats, update results, etc.)
- ✅ **Browser History**: All history items related to your tracked manhwa URLs
- ✅ **Bookmarks**: All bookmarks (especially useful for folder-based organization)

### Export File Format

The exported file contains:
```json
{
  "exportDate": "2024-01-01T12:00:00.000Z",
  "version": "2.0",
  "source": "extension",
  "metadata": {
    "browserInfo": "...",
    "timestamp": 1234567890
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

## Importing Data in Website

1. Open the website version (using Cursor's browser or dev server)
2. Click "Import Extension Data"
3. Select the exported JSON file
4. Your data will be loaded:
   - Manhwa list will be available
   - Browser history and bookmarks are stored for reference
   - You can now test features with real extension data

## Development Workflow

### Using Cursor's Browser (Recommended)

1. **Open website in Cursor's browser**:
   - Right-click `website/index.html` → "Open in Browser"
   - Or use Cursor's browser feature

2. **Make changes**:
   - Edit files in `src/` or `website/`
   - Refresh the browser to see changes

3. **Test with real data**:
   - Export data from extension
   - Import in website
   - Test features with your actual data

### Using Dev Server (Optional)

If you want hot-reload:

1. **Start server**:
   ```bash
   npm run dev:website
   ```

2. **Open in browser**:
   - Navigate to `http://localhost:3000/website/index.html`
   - Changes auto-reload

## Building Extension

When ready to test in extension format:

```bash
npm run build:extension
```

This creates/updates the `extension/` directory. Load it as an unpacked extension in your browser.

## Tips

1. **Export regularly** to have backup snapshots
2. **Use website for rapid development** - faster than rebuilding extension
3. **Import real data** to test edge cases and real-world scenarios
4. **Browser history and bookmarks** help test folder-based features and history parsing
