/**
 * Build script to convert shared codebase to extension format
 */
const fs = require('fs');
const path = require('path');

const SRC_DIR = path.join(__dirname, '..', 'src');
const EXTENSION_DIR = path.join(__dirname, '..', 'extension');
const MANHWA_DIR = path.join(__dirname, '..', 'manhwa-update-tracker');

// Ensure extension directory exists
if (!fs.existsSync(EXTENSION_DIR)) {
  fs.mkdirSync(EXTENSION_DIR, { recursive: true });
} else {
  // Clean extension directory
  fs.rmSync(EXTENSION_DIR, { recursive: true, force: true });
  fs.mkdirSync(EXTENSION_DIR, { recursive: true });
}

// Files to copy directly from manhwa-update-tracker
const filesToCopy = [
  'manifest.json',
  'popup.html',
  'options.html',
  'updates.html',
  'custom_history.html',
  'style.css',
  'options.css',
  'updates.css',
  'popup.js',
  'options.js',
  'updates.js',
  'custom_history.js',
  'content_script.js',
  'background.js',
  'export-all-data.js',
  'icons'
];

console.log('📦 Building extension from shared codebase...\n');

// Copy files
filesToCopy.forEach(file => {
  const sourcePath = path.join(MANHWA_DIR, file);
  const destPath = path.join(EXTENSION_DIR, file);
  
  if (fs.existsSync(sourcePath)) {
    const stat = fs.statSync(sourcePath);
    
    if (stat.isDirectory()) {
      // Copy directory recursively
      copyDirectory(sourcePath, destPath);
    } else {
      // Copy file
      fs.mkdirSync(path.dirname(destPath), { recursive: true });
      fs.copyFileSync(sourcePath, destPath);
    }
    console.log(`✓ Copied ${file}`);
  } else {
    console.warn(`⚠ File not found: ${file}`);
  }
});

// Copy src/api files (for future modular imports)
const srcApiDir = path.join(SRC_DIR, 'api');
const extApiDir = path.join(EXTENSION_DIR, 'src', 'api');

if (fs.existsSync(srcApiDir)) {
  copyDirectory(srcApiDir, extApiDir);
  console.log('✓ Copied src/api');
}

// Copy src/core files
const srcCoreDir = path.join(SRC_DIR, 'core');
const extCoreDir = path.join(EXTENSION_DIR, 'src', 'core');

if (fs.existsSync(srcCoreDir)) {
  copyDirectory(srcCoreDir, extCoreDir);
  console.log('✓ Copied src/core');
}

function copyDirectory(source, dest) {
  if (!fs.existsSync(dest)) {
    fs.mkdirSync(dest, { recursive: true });
  }
  
  const entries = fs.readdirSync(source, { withFileTypes: true });
  
  for (const entry of entries) {
    const sourcePath = path.join(source, entry.name);
    const destPath = path.join(dest, entry.name);
    
    if (entry.isDirectory()) {
      copyDirectory(sourcePath, destPath);
    } else {
      fs.copyFileSync(sourcePath, destPath);
    }
  }
}

console.log('\n✅ Extension build complete!');
console.log(`📁 Extension files are in: ${EXTENSION_DIR}`);
console.log('\n💡 Next steps:');
console.log('   1. Load the extension from the "extension" directory');
console.log('   2. Or run: npm run build:extension to rebuild\n');
