import zipfile
import os
from datetime import datetime

def compress_manhwa_tracker():
    # Get current date and time
    now = datetime.now()
    
    # Format as mm-dd hh;mm (using semicolon since colon is not allowed in Windows filenames)
    timestamp = now.strftime("%m-%d %H;%M")
    
    # Create zip filename
    zip_filename = f"{timestamp}.zip"
    
    # Source folder to compress
    source_folder = "manhwa-update-tracker"
    
    # Check if source folder exists
    if not os.path.exists(source_folder):
        print(f"Error: {source_folder} folder not found!")
        return
    
    print(f"Compressing {source_folder} into {zip_filename}...")
    
    # Create zip file
    with zipfile.ZipFile(zip_filename, 'w', zipfile.ZIP_DEFLATED) as zipf:
        # Walk through all files and subdirectories
        for root, dirs, files in os.walk(source_folder):
            for file in files:
                # Get the full file path
                file_path = os.path.join(root, file)
                # Get the relative path for the zip archive (relative to source_folder, not its parent)
                arc_path = os.path.relpath(file_path, source_folder)
                # Add file to zip
                zipf.write(file_path, arc_path)
                print(f"Added: {arc_path}")
    
    print(f"Successfully created {zip_filename}")
    print(f"Archive size: {os.path.getsize(zip_filename)} bytes")

if __name__ == "__main__":
    compress_manhwa_tracker()
