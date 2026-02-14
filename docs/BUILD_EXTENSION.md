# Building and Packaging the Extension

## Quick Steps

### Option 1: All-in-One (Python Script - Recommended)

```bash
python scripts/build_and_package.py
```

Or using npm:
```bash
npm run build
```

This single command:
- Builds the extension
- Creates the zip file
- Cleans up old zip files

### Option 2: Step-by-Step

1. **Build the extension:**
   ```bash
   npm run build:extension
   ```
   This creates the `extension/` folder with all necessary files.

2. **Create a zip file:**
   ```bash
   npm run compress
   ```
   This creates a zip file named `MUT MM-DD HH;MM.zip` in the root directory.

## Detailed Instructions

### Step 1: Build the Extension

The build process copies files from `manhwa-update-tracker/` and `src/` into the `extension/` folder:

```bash
npm run build:extension
```

**What this does:**
- Copies all extension files (HTML, JS, CSS, manifest, icons)
- Copies shared code from `src/`
- Creates a ready-to-load extension in the `extension/` folder

### Step 2: Create Distribution Zip

Create a zip file for distribution:

```bash
npm run compress
```

**Or manually:**
```bash
python scripts/compress_manhwa_tracker.py
```

**Output:**
- Creates `MUT MM-DD HH;MM.zip` (e.g., `MUT 01-19 14;30.zip`)
- Contains all files from the `extension/` folder
- Ready for distribution or installation

## Loading the Extension

### Option A: Load Unpacked (Development)

1. Open your browser's extension management page:
   - **Chrome/Edge**: `chrome://extensions` or `edge://extensions`
   - **Firefox**: `about:debugging#/runtime/this-firefox`

2. Enable Developer Mode (if needed)

3. Click "Load unpacked" (Chrome) or "Load Temporary Add-on" (Firefox)

4. Select the `extension/` folder

### Option B: Install from Zip (Firefox)

1. Build and compress the extension:
   ```bash
   npm run build:extension
   npm run compress
   ```

2. In Firefox:
   - Go to `about:addons`
   - Click gear icon → "Install Add-on From File..."
   - Select the `MUT *.zip` file

   **Note:** You may need to rename `.zip` to `.xpi` for Firefox

3. For Firefox Developer/Nightly, you may need to:
   - Set `xpinstall.signatures.required` to `false` in `about:config`

## Troubleshooting

**Build fails:**
- Make sure `manhwa-update-tracker/` directory exists
- Check that all source files are present

**Compress fails:**
- Make sure you've run `npm run build:extension` first
- Check that Python is installed and accessible
- Verify the `extension/` folder exists

**Extension won't load:**
- Check browser console for errors
- Verify `manifest.json` is valid
- Ensure all required files are in the `extension/` folder

## File Locations

- **Built extension**: `extension/` folder
- **Zip file**: Root directory (`MUT *.zip`)
- **Source code**: `manhwa-update-tracker/` folder
- **Shared code**: `src/` folder
