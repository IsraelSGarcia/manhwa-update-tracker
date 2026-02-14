# Shared Codebase Architecture

This project has been restructured to support both a browser extension and a website version using the same codebase.

## 📁 Directory Structure

```
manhwa-checker/
├── src/                    # Shared source code
│   ├── api/               # API abstraction layer
│   │   ├── storage.js     # Storage API (extension vs website)
│   │   └── runtime.js     # Runtime API (extension vs website)
│   ├── core/              # Core business logic
│   │   └── manhwa-manager.js  # Manhwa list management
│   └── ui/                # Shared UI components
│       └── style.css      # Shared styles
├── website/               # Website version
│   ├── index.html         # Main website page
│   ├── app.js             # Website application entry
│   └── server.cjs         # Development server with hot-reload
├── extension/             # Extension build output (generated)
├── manhwa-update-tracker/ # Original extension files (source)
├── scripts/               # Build and utility scripts
│   ├── build-extension.cjs # Build extension from shared code
│   └── export-extension-data.js  # Export extension data
└── package.json           # Node.js dependencies and scripts
```

## 🚀 Quick Start

### Setup

1. Install dependencies:
```bash
npm install
```

### Development

#### Website Development

**Using Cursor's Browser (Recommended):**
1. Open `website/index.html` directly in Cursor's browser feature
2. Edit files in `src/` or `website/`
3. Refresh the browser to see changes

**Alternative: Dev Server (Optional):**
Start the development server for hot-reload:
```bash
npm run dev:website
```

This will:
- Start a server at `http://localhost:3000`
- Watch for file changes and auto-reload
- Enable real-time development

#### Extension Development

Build the extension:
```bash
npm run build:extension
```

This copies files from `manhwa-update-tracker/` to `extension/`, including any shared code from `src/`.

Then load the `extension/` directory as an unpacked extension in your browser.

### Export Extension Data

To simulate the extension in the website, export data from the extension:

1. Open the extension's options page
2. Use the export functionality, or
3. Run the export script from the browser console:
```javascript
// In extension context
exportExtensionData();
```

Then import the exported JSON file in the website version.

## 🔄 Workflow

### Making Changes

1. **Shared Code**: Edit files in `src/` - changes affect both extension and website
2. **Extension-Specific**: Edit files in `manhwa-update-tracker/`, then rebuild
3. **Website-Specific**: Edit files in `website/`

### Hot Reload (Website)

When developing the website:
- Edit files in `src/` or `website/`
- The browser will automatically reload
- Changes appear immediately

### Extension Rebuild

When making extension changes:
- Edit files in `manhwa-update-tracker/`
- Run `npm run build:extension`
- Reload the extension in your browser

## 🏗️ Architecture

### API Abstraction Layer

The `src/api/` directory contains abstraction layers that handle differences between:
- Browser extension APIs (`browser.storage`, `browser.runtime`, etc.)
- Website APIs (`localStorage`, custom events, etc.)

This allows the same code to work in both environments.

### Core Logic

Business logic in `src/core/` is environment-agnostic:
- Uses the abstraction layers
- Works in both extension and website
- Contains no environment-specific code

### UI Components

Shared UI components can be used in both:
- Extension HTML pages
- Website pages

## 📦 Data Import/Export

### Exporting from Extension

The extension can export all its data:
- Manhwa list
- Check statistics
- Update results
- Browser history (related to tracked URLs)
- Bookmarks
- History (if available)

### Importing to Website

The website can import this data to:
- Simulate the extension experience
- Test features without the extension
- Migrate data between environments

## 🔧 Customization

### Adding New Features

1. **Shared Feature**: Add to `src/core/` or `src/api/`
2. **Extension-Only**: Add to `manhwa-update-tracker/`
3. **Website-Only**: Add to `website/`

### Environment Detection

The code automatically detects the environment:
- Extension: `typeof browser !== 'undefined'`
- Website: Standard browser environment

## 📝 Notes

- The extension build process currently copies files; future versions may bundle/transpile
- Hot reload only works for website development
- Extension requires manual reload after rebuild
- Shared code should remain environment-agnostic
