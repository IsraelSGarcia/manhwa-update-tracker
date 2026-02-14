# Troubleshooting Export Buttons

If the export buttons aren't working, follow these steps:

## Step 1: Check Browser Console

1. **Open the Options page**
2. **Open browser console** (F12)
3. **Look for these messages when page loads:**
   - `[OPTIONS] Initializing...`
   - `[OPTIONS] exportManhwaListButton: <button>`
   - `[OPTIONS] exportAllDataButton: <button>`
   - `[OPTIONS] Export Manhwa List button found, attaching listener`
   - `[OPTIONS] Export All Data button found, attaching listener`

## Step 2: Test Button Click

1. **Click an export button**
2. **Check console for:**
   - `[OPTIONS] Export Manhwa List button clicked` OR
   - `[OPTIONS] Export All Data button clicked`
   - Follow-up messages showing progress

## Step 3: Common Issues

### Buttons not found in console
- **Solution:** Rebuild the extension (`npm run build:extension`) and reload

### No click messages when clicking
- **Solution:** Button might be disabled or blocked by another element
- Check if button is visible and clickable
- Try right-click → Inspect to verify button element

### Click messages appear but no download
- **Solution:** Check browser download settings
- Some browsers block automatic downloads
- Look for download permission prompts

### Error messages in console
- **Solution:** Check the error message
- Common issues:
  - `browser is not defined` → Script loading issue
  - `Cannot read property` → Missing data
  - `Permission denied` → Browser permission issue

## Step 4: Manual Test via Console

If buttons don't work, test directly in console:

```javascript
// Test Export Manhwa List
handleExportManhwaList()

// Test Export All Data
handleExportAllData()

// Or test the export function directly
exportExtensionData()
```

## Step 5: Verify Files Are Loaded

Check if scripts are loading:

```javascript
// In browser console on options page:
typeof handleExportManhwaList  // Should be "function"
typeof handleExportAllData     // Should be "function"
typeof exportExtensionData     // Should be "function"
```

If any are `undefined`, the scripts aren't loading properly.

## Step 6: Rebuild and Reload

1. **Rebuild extension:**
   ```bash
   npm run build:extension
   ```

2. **Reload extension in browser:**
   - Go to extension management page
   - Click reload/refresh button for the extension

3. **Refresh options page**

## Still Not Working?

1. **Check for JavaScript errors:**
   - Look for red error messages in console
   - Check if any scripts failed to load

2. **Verify file paths:**
   - Make sure `export-all-data.js` is in the extension folder
   - Check that `options.html` loads both scripts

3. **Try in incognito/private mode:**
   - Extensions sometimes behave differently
   - Rules out cache issues

4. **Check browser permissions:**
   - Extension needs storage, history, and bookmarks permissions
   - Check manifest.json has all required permissions
