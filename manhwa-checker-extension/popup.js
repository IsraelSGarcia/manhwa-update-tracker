document.addEventListener('DOMContentLoaded', () => {
  const checkManhwaButton = document.getElementById('checkManhwaButton');
  const statusMessage = document.getElementById('status'); // Was statusMessage, changed to 'status' to match HTML
  const openOptionsPageLink = document.getElementById('openOptionsPage');
  const viewNewChaptersButton = document.getElementById('viewNewChaptersButton'); // New button

  // Elements for bookmark checking in popup
  const bookmarkSection = document.getElementById('bookmarkSection');
  const bookmarkFolderSelectPopup = document.getElementById('bookmarkFolderSelectPopup');
  const checkBookmarkFolderButtonPopup = document.getElementById('checkBookmarkFolderButtonPopup');
  const bookmarkStatusPopup = document.getElementById('bookmarkStatusPopup');

  // Initial status
  if (statusMessage) statusMessage.textContent = 'Ready. Click button to check.';

  // --- Event Listeners ---
  if (checkManhwaButton) {
    checkManhwaButton.addEventListener('click', async () => {
      if (statusMessage) statusMessage.textContent = 'Checking... please wait.';
      if (viewNewChaptersButton) viewNewChaptersButton.style.display = 'none'; // Hide while checking
      try {
        const response = await browser.runtime.sendMessage({ command: "checkManhwa" });
        if (statusMessage) statusMessage.textContent = response && response.status ? response.status : 'Finished checking.';
        if (response && response.error) {
          console.error("[Popup] Error from background (checkManhwa):", response.status);
        }
        // After check, update the button visibility
        checkAndUpdateViewChaptersButtonVisibility(); 
      } catch (error) {
        console.error("[Popup] Error sending checkManhwa message:", error);
        if (statusMessage) statusMessage.textContent = 'Error: ' + error.message;
        checkAndUpdateViewChaptersButtonVisibility(); // Also check on error, might be old data
      }
    });
  }

  if (openOptionsPageLink) {
    openOptionsPageLink.addEventListener('click', (event) => {
      event.preventDefault();
      browser.runtime.openOptionsPage();
    });
  }

  if (checkBookmarkFolderButtonPopup) {
      checkBookmarkFolderButtonPopup.addEventListener('click', handleCheckBookmarkFolderPopup);
  }

  if (viewNewChaptersButton) {
    viewNewChaptersButton.addEventListener('click', () => {
      browser.tabs.create({ url: "updates.html" });
    });
  }

  // --- Bookmark Functions (adapted from options.js) ---
  async function loadBookmarkFoldersPopup() {
    if (typeof browser !== "undefined" && typeof browser.bookmarks !== "undefined") {
        bookmarkSection.style.display = 'block'; // Show the section
        try {
            const tree = await browser.bookmarks.getTree();
            if (!bookmarkFolderSelectPopup) return;
            bookmarkFolderSelectPopup.innerHTML = ''; // Clear loading/error
            
            function populateFolders(bookmarkItem, depth) {
                if (bookmarkItem.type === 'folder') {
                    if (bookmarkItem.id !== 'root________' && 
                        bookmarkItem.id !== 'menu________' && 
                        bookmarkItem.id !== 'toolbar_____' &&
                        bookmarkItem.id !== 'unfiled_____' &&
                        bookmarkItem.id !== 'mobile______' &&
                        bookmarkItem.title ) {
                        const option = document.createElement('option');
                        option.value = bookmarkItem.id;
                        option.textContent = '- '.repeat(depth) + bookmarkItem.title;
                        bookmarkFolderSelectPopup.appendChild(option);
                    }
                    if (bookmarkItem.children) {
                        for (const child of bookmarkItem.children) {
                            populateFolders(child, depth + 1);
                        }
                    }
                }
            }
            tree[0].children.forEach(childNode => populateFolders(childNode, 0));

            if (bookmarkFolderSelectPopup.options.length === 0) {
                bookmarkFolderSelectPopup.innerHTML = '<option value="">No bookmark folders found</option>';
                if (checkBookmarkFolderButtonPopup) checkBookmarkFolderButtonPopup.disabled = true;
            } else {
                 if (checkBookmarkFolderButtonPopup) checkBookmarkFolderButtonPopup.disabled = false;
            }
        } catch (e) {
            console.error("[Popup] Error loading bookmark folders:", e);
            if (bookmarkFolderSelectPopup) bookmarkFolderSelectPopup.innerHTML = '<option value="">Error loading folders</option>';
            if (bookmarkStatusPopup) bookmarkStatusPopup.textContent = "Err loading folders: " + (e.message || JSON.stringify(e));
            if (checkBookmarkFolderButtonPopup) checkBookmarkFolderButtonPopup.disabled = true;
            bookmarkSection.style.display = 'block'; // Still display section to show error
        }
    } else {
        console.warn("[Popup] browser.bookmarks API is not available.");
        if (bookmarkStatusPopup) bookmarkStatusPopup.textContent = "Bookmarks feature not available on this device.";
        bookmarkSection.style.display = 'none'; // Hide the entire section if API not there
    }
  }

  async function handleCheckBookmarkFolderPopup() {
    if (!bookmarkFolderSelectPopup || !bookmarkStatusPopup) return;

    const folderId = bookmarkFolderSelectPopup.value;
    if (!folderId) {
      bookmarkStatusPopup.textContent = 'Please select a folder.';
      return;
    }
    bookmarkStatusPopup.textContent = `Checking folder...`;
    console.log(`[Popup] Requesting check for bookmark folder ID: ${folderId}`);
    try {
      const response = await browser.runtime.sendMessage({
          command: "checkBookmarkFolder",
          folderId: folderId
      });
      if (response && response.status) {
          bookmarkStatusPopup.textContent = response.status;
      } else {
           bookmarkStatusPopup.textContent = "Request sent. Check console.";
      }
      if(response && response.error) {
           console.error("[Popup] Error from background (checkBookmarkFolder):", response.status)
      }
    } catch (e) {
      console.error("[Popup] Error sending checkBookmarkFolder message:", e);
      bookmarkStatusPopup.textContent = "Error: " + e.message;
    }
  }

  // Function to check and update visibility of 'View New Chapters' button
  async function checkAndUpdateViewChaptersButtonVisibility() {
    if (!viewNewChaptersButton) return;
    try {
      const data = await browser.storage.local.get('newChapterUpdates');
      const updates = data.newChapterUpdates || [];
      if (updates.length > 0) {
        viewNewChaptersButton.style.display = 'block';
        viewNewChaptersButton.textContent = `View ${updates.length} New Chapter(s)`;
      } else {
        viewNewChaptersButton.style.display = 'none';
      }
    } catch (e) {
      console.error("[Popup] Error checking for new chapter updates visibility:", e);
      viewNewChaptersButton.style.display = 'none'; // Hide on error
    }
  }

  // Initialize
  loadBookmarkFoldersPopup();
  checkAndUpdateViewChaptersButtonVisibility();

}); 