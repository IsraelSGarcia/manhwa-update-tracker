import os
import shutil
from datetime import datetime

# --- Configuration ---
EXTENSION_SOURCE_DIR = 'manhwa-checker-extension'  # The folder containing your extension files
# PHONE_DESTINATION_PATH_DISPLAY is for user instruction only
PHONE_DESTINATION_PATH_DISPLAY = r'This PC\realme 11 5G\Internal shared storage\Download\manhwa-project'
# -------------------

def create_extension_archive_for_manual_transfer():
    """
    Packages the extension files into a .zip file with a MMDD-HHMM timestamp.
    Provides instructions for manual transfer to an MTP device.
    """
    
    # Desired format: MMDD-HHMM
    timestamp = datetime.now().strftime("%m%d-%H%M") 
    output_filename_base = timestamp # The base filename is now just the timestamp
    output_zip_filename = f"{output_filename_base}.zip"
    output_xpi_filename_suggestion = f"{output_filename_base}.xpi" # For user info

    # Ensure the source directory exists
    if not os.path.isdir(EXTENSION_SOURCE_DIR):
        print(f"Error: Source directory '{EXTENSION_SOURCE_DIR}' not found.")
        return

    print(f"Packaging extension from '{EXTENSION_SOURCE_DIR}'...")

    try:
        # shutil.make_archive will create a file named {output_filename_base}.zip
        shutil.make_archive(output_filename_base,  
                            'zip',                 
                            root_dir=EXTENSION_SOURCE_DIR)
        
        local_zip_path = os.path.abspath(output_zip_filename)
        print(f"\nSuccessfully created '{output_zip_filename}'.")
        print(f"It is located at: {local_zip_path}")

        print("\n--- Action Required: Manual File Transfer ---")
        print("Direct programmatic file transfer to MTP devices like your phone is complex.")
        print("Please manually copy the generated .zip file to your phone.")
        print(f"1. Open File Explorer on your PC.")
        print(f"2. Navigate to the folder where the script saved the ZIP file: {os.path.dirname(local_zip_path)}")
        print(f"3. Find the file: '{output_zip_filename}'.")
        print(f"4. Connect your phone ('realme 11 5G') to your PC and ensure it's in File Transfer (MTP) mode.")
        print(f"5. In another File Explorer window, navigate to your phone's destination folder: \n   '{PHONE_DESTINATION_PATH_DISPLAY}'")
        print(f"6. Drag and drop or copy-paste '{output_zip_filename}' from your PC to that phone folder.")
        
        print("\n--- Next Steps on Phone ---")
        print(f"On your phone, find '{output_zip_filename}' in the destination folder.")
        print(f"Rename it to '{output_xpi_filename_suggestion}' and install in Firefox.")

    except FileNotFoundError:
        print(f"Error: One of the files in '{EXTENSION_SOURCE_DIR}' was not found during zipping.")
    except Exception as e:
        print(f"An unexpected error occurred during packaging: {e}")

if __name__ == '__main__':
    create_extension_archive_for_manual_transfer() 