# Quick Start Guide - Shared Codebase

## 🎯 Overview

Your project has been transformed to support both browser extension and website versions using a shared codebase. You can now:

- Develop features once and use them in both extension and website
- Watch changes in real-time during website development
- Easily build the extension from shared code
- Export extension data to simulate in the website

## 🚀 Getting Started

### 1. Install Dependencies

```bash
npm install
```

### 2. Develop the Website (Recommended for Development)

You can use Cursor's built-in browser feature to watch changes in real-time:

1. Open `website/index.html` in Cursor's browser
2. Edit files in `src/` or `website/`
3. Refresh the browser to see changes

**Alternative: Use dev server** (optional, for hot-reload):
```bash
npm run dev:website
```

**Benefits:**
- ✅ Use Cursor's browser for instant viewing
- ✅ Edit code and see changes by refreshing
- ✅ Test features without extension context
- ✅ Faster iteration cycle

### 3. Export & Import Extension Data

To test with your **real extension data** (includes everything: storage, browser history, bookmarks):

1. **Export from Extension:**
   - Open extension options page
   - Click **"Export All Data (History, Bookmarks, etc.)"** button
   - Or run in browser console: `exportExtensionData()`
   - This exports: manhwa list, check stats, browser history, bookmarks, and all extension data

2. **Import in Website:**
   - Open the website version in Cursor's browser
   - Click "Import Extension Data"
   - Select the exported JSON file
   - Your full data will be loaded for realistic testing

### 4. Build Extension

When ready to test in extension format:

```bash
npm run build:extension
```

This creates/updates the `extension/` directory. Load it as an unpacked extension in your browser.

### 5. Create Extension Zip File

To create a distributable zip file:

```bash
npm run compress
```

This creates `MUT MM-DD HH;MM.zip` in the root directory. See [Build Extension Guide](BUILD_EXTENSION.md) for details.

## 📁 Project Structure

```
manhwa-checker/
├── src/                          # ✨ SHARED CODE - Edit here!
│   ├── api/                     # API abstractions
│   │   ├── storage.js           # Storage API (extension ↔ website)
│   │   └── runtime.js           # Runtime API (extension ↔ website)
│   └── core/                    # Business logic
│       └── manhwa-manager.js    # Manhwa list management
│
├── website/                      # Website version
│   ├── index.html               # Main page
│   ├── app.js                   # Website entry point
│   └── server.cjs               # Dev server (hot-reload)
│
├── extension/                    # Extension build (auto-generated)
│   └── [copied files from manhwa-update-tracker/]
│
├── scripts/
│   ├── build-extension.cjs      # Build script
│   └── export-extension-data.js # Export utility
│
└── manhwa-update-tracker/       # Original extension source
```

## 🔄 Development Workflow

### Recommended Workflow

1. **Edit shared code** in `src/`
2. **Test in website** - changes appear instantly (hot reload)
3. **Build extension** when ready - `npm run build:extension`
4. **Test in extension** - reload extension in browser

### Making Changes

#### Shared Features (affects both)
- Edit files in `src/api/` or `src/core/`
- Test in website first (fast)
- Build extension and test there

#### Extension-Only Features
- Edit files in `manhwa-update-tracker/`
- Run `npm run build:extension`
- Test in extension

#### Website-Only Features
- Edit files in `website/`
- Changes appear immediately (hot reload)

## 💡 Tips

1. **Use website for rapid development** - instant feedback
2. **Use extension for final testing** - real-world environment
3. **Export/import data** - test with real extension data in website
4. **Keep code environment-agnostic** - use API abstractions in `src/api/`

## 🛠️ Available Commands

```bash
npm run dev:website      # Start website dev server (hot-reload)
npm run build:extension  # Build extension from shared code
npm install              # Install dependencies
```

## 📝 Notes

- **Hot reload** only works for website development
- **Extension** requires manual reload after rebuild
- **Shared code** should use API abstractions, not direct browser APIs
- **ES modules** work in website; extension uses copied files (may need bundling for full ES support)

## 🎓 Key Concepts

### API Abstraction

The `src/api/` layer handles differences between:
- Extension: `browser.storage.local`, `browser.runtime.sendMessage`
- Website: `localStorage`, custom events

### Shared Logic

Code in `src/core/` works in both environments because it uses the abstraction layer, not direct browser APIs.

### Import/Export

- **Export**: Get all extension data as JSON
- **Import**: Load extension data into website for testing

## ❓ Troubleshooting

**Build fails?**
- Make sure `manhwa-update-tracker/` directory exists with source files

**Website won't load modules?**
- Check browser console for errors
- Ensure files are being served correctly (check server logs)

**Hot reload not working?**
- Restart the dev server
- Check that port 3000 and 3001 are available

**Extension data not importing?**
- Check JSON file format
- Verify it was exported from extension correctly
