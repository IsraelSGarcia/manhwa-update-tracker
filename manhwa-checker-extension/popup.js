document.addEventListener('DOMContentLoaded', () => {
  const checkManhwaButton = document.getElementById('checkManhwaButton');
  const statusMessage = document.getElementById('status'); // Was statusMessage, changed to 'status' to match HTML
  const openOptionsPageLink = document.getElementById('openOptionsPage');
  const viewNewChaptersButton = document.getElementById('viewNewChaptersButton'); // New button

  // Removed bookmark-related element retrievals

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
          // Error from background (checkManhwa)
        }
        // After check, update the button visibility
        checkAndUpdateViewChaptersButtonVisibility(); 
      } catch (error) {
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

  // Removed event listener for checkBookmarkFolderButtonPopup

  if (viewNewChaptersButton) {
    viewNewChaptersButton.addEventListener('click', () => {
      browser.tabs.create({ url: "updates.html" });
    });
  }

  // --- Bookmark Functions (adapted from options.js) ---
  // Removed loadBookmarkFoldersPopup and handleCheckBookmarkFolderPopup functions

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
      viewNewChaptersButton.style.display = 'none'; // Hide on error
    }
  }

  // Removed call to loadBookmarkFoldersPopup()
  checkAndUpdateViewChaptersButtonVisibility();

}); 