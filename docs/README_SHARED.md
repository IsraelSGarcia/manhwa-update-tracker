# Manhwa Checker - Shared Codebase

This project has been transformed to support both a browser extension and a website version using the same codebase. You can develop features once and have them work in both environments.

## 🎯 Key Features

- **Shared Codebase**: Write code once, use it in both extension and website
- **Hot Reload Development**: Watch files change in real-time during website development
- **Easy Extension Building**: Convert shared code to extension format with one command
- **Data Import/Export**: Export extension data to test in the website version

## 📚 Documentation

See [SHARED_CODEBASE.md](./SHARED_CODEBASE.md) for detailed architecture and usage information.

## 🚀 Quick Start

### 1. Install Dependencies

```bash
npm install
```

### 2. Develop the Website (with Hot Reload)

```bash
npm run dev:website
```

Then open `http://localhost:3000/website/index.html` in your browser. Changes to files in `src/` or `website/` will automatically reload the page.

### 3. Build the Extension

```bash
npm run build:extension
```

This copies files to the `extension/` directory. Load that directory as an unpacked extension in your browser.

### 4. Export Extension Data

In the extension's browser console or options page, export your data:

```javascript
exportExtensionData();
```

Then import the downloaded JSON file in the website version to simulate your extension data.

## 📁 Project Structure

```
├── src/              # Shared source code
│   ├── api/         # API abstractions (storage, runtime)
│   └── core/        # Business logic
├── website/         # Website version
├── extension/       # Extension build output (auto-generated)
├── scripts/         # Build and utility scripts
└── manhwa-update-tracker/  # Original extension source
```

## 🔄 Development Workflow

1. **Edit shared code** in `src/` - changes affect both extension and website
2. **Test in website** - see changes immediately with hot reload
3. **Build extension** - run `npm run build:extension` to update extension
4. **Test in extension** - reload the extension in your browser

## 💡 Tips

- Use the website version for rapid development and testing
- Use the extension version for final testing and production
- Export extension data to test realistic scenarios in the website
- Hot reload only works for website development (extension requires manual reload)

## 📝 Notes

- The extension currently uses Manifest v2
- ES modules work in the website; extension may need bundling for full ES module support
- Shared code should remain environment-agnostic (use API abstractions)
