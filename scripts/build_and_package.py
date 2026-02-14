#!/usr/bin/env python3
"""
Build and package the Manhwa Checker extension
Combines building the extension and creating a zip file for distribution
"""

import zipfile
import os
import shutil
import glob
from datetime import datetime
from pathlib import Path

# Directories
ROOT_DIR = Path(__file__).parent.parent
SRC_DIR = ROOT_DIR / "src"
EXTENSION_DIR = ROOT_DIR / "extension"
MANHWA_DIR = ROOT_DIR / "manhwa-update-tracker"

# Files to copy from manhwa-update-tracker
FILES_TO_COPY = [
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
    'icons',
    'export-all-data.js'  # Include export script if it exists
]


def copy_directory(source, dest):
    """Recursively copy a directory"""
    if not source.exists():
        print(f"⚠ Source directory not found: {source}")
        return False
    
    if dest.exists():
        shutil.rmtree(dest)
    
    shutil.copytree(source, dest)
    return True


def copy_file(source, dest):
    """Copy a single file"""
    if not source.exists():
        print(f"⚠ File not found: {source}")
        return False
    
    dest.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(source, dest)
    return True


def build_extension():
    """Build the extension by copying files to extension/ directory"""
    print("📦 Building extension from shared codebase...\n")
    
    # Clean and create extension directory
    if EXTENSION_DIR.exists():
        print("🧹 Cleaning existing extension directory...")
        shutil.rmtree(EXTENSION_DIR)
    
    EXTENSION_DIR.mkdir(parents=True, exist_ok=True)
    
    copied_count = 0
    skipped_count = 0
    
    # Copy files from manhwa-update-tracker
    for item in FILES_TO_COPY:
        source = MANHWA_DIR / item
        dest = EXTENSION_DIR / item
        
        if source.exists():
            if source.is_dir():
                if copy_directory(source, dest):
                    print(f"✓ Copied directory: {item}")
                    copied_count += 1
            else:
                if copy_file(source, dest):
                    print(f"✓ Copied file: {item}")
                    copied_count += 1
        else:
            print(f"⚠ Skipped (not found): {item}")
            skipped_count += 1
    
    # Copy shared src/api directory
    src_api_dir = SRC_DIR / "api"
    ext_api_dir = EXTENSION_DIR / "src" / "api"
    if src_api_dir.exists():
        if copy_directory(src_api_dir, ext_api_dir):
            print("✓ Copied src/api")
            copied_count += 1
    
    # Copy shared src/core directory
    src_core_dir = SRC_DIR / "core"
    ext_core_dir = EXTENSION_DIR / "src" / "core"
    if src_core_dir.exists():
        if copy_directory(src_core_dir, ext_core_dir):
            print("✓ Copied src/core")
            copied_count += 1
    
    print(f"\n✅ Extension build complete!")
    print(f"   Copied: {copied_count} items")
    if skipped_count > 0:
        print(f"   Skipped: {skipped_count} items (not found)")
    print(f"📁 Extension files are in: {EXTENSION_DIR}\n")
    
    return True


def create_zip_file():
    """Create a zip file from the extension directory"""
    if not EXTENSION_DIR.exists():
        print("❌ Error: extension/ folder not found!")
        print("   Hint: Run build_extension() first")
        return None
    
    # Generate timestamp
    now = datetime.now()
    timestamp = now.strftime("%m-%d %H;%M")
    zip_filename = ROOT_DIR / f"MUT {timestamp}.zip"
    
    # Delete previous zip files
    print("🧹 Cleaning up old zip files...")
    for old_zip in ROOT_DIR.glob("MUT *.zip"):
        try:
            old_zip.unlink()
            print(f"   Deleted: {old_zip.name}")
        except Exception as e:
            print(f"   ⚠ Could not delete {old_zip.name}: {e}")
    
    # Create zip file
    print(f"\n📦 Compressing extension into {zip_filename.name}...")
    
    total_files = 0
    with zipfile.ZipFile(zip_filename, 'w', zipfile.ZIP_DEFLATED) as zipf:
        for root, dirs, files in os.walk(EXTENSION_DIR):
            # Skip hidden directories
            dirs[:] = [d for d in dirs if not d.startswith('.')]
            
            for file in files:
                # Skip hidden files
                if file.startswith('.'):
                    continue
                
                file_path = Path(root) / file
                # Get relative path from extension directory
                arc_path = file_path.relative_to(EXTENSION_DIR)
                
                zipf.write(file_path, arc_path)
                total_files += 1
    
    zip_size = zip_filename.stat().st_size
    size_mb = zip_size / (1024 * 1024)
    
    print(f"✅ Successfully created {zip_filename.name}")
    print(f"   Files: {total_files}")
    print(f"   Size: {size_mb:.2f} MB ({zip_size:,} bytes)")
    print(f"📁 Location: {zip_filename}\n")
    
    return zip_filename


def main():
    """Main function"""
    print("=" * 60)
    print("Manhwa Checker - Build and Package Script")
    print("=" * 60)
    print()
    
    # Check if manhwa-update-tracker exists
    if not MANHWA_DIR.exists():
        print(f"❌ Error: Source directory not found: {MANHWA_DIR}")
        print("   Please make sure manhwa-update-tracker/ exists")
        return 1
    
    try:
        # Build extension
        if not build_extension():
            print("❌ Build failed!")
            return 1
        
        # Create zip file
        zip_file = create_zip_file()
        if not zip_file:
            print("❌ Failed to create zip file!")
            return 1
        
        print("=" * 60)
        print("✅ All done!")
        print("=" * 60)
        print("\n💡 Next steps:")
        print("   1. Load extension/ as unpacked extension for testing")
        print(f"   2. Use {zip_file.name} for distribution")
        print()
        
        return 0
        
    except Exception as e:
        print(f"\n❌ Error: {e}")
        import traceback
        traceback.print_exc()
        return 1


if __name__ == "__main__":
    exit(main())
