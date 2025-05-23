document.addEventListener('DOMContentLoaded', () => {
  const checkManhwaButton = document.getElementById('checkManhwaButton');
  const statusMessage = document.getElementById('status'); // Was statusMessage, changed to 'status' to match HTML
  const openOptionsPageLink = document.getElementById('openOptionsPage');
  const viewNewChaptersButton = document.getElementById('viewNewChaptersButton'); // New button
  const lastCheckInfo = document.getElementById('lastCheckInfo'); // New element for duration

  // Removed bookmark-related element retrievals

  // Initial status
  if (statusMessage) statusMessage.textContent = 'Ready. Click button to check.';

  // Function to update status and last check info
  function updateDisplay(message, duration = null, updatesCount = null) {
    if (statusMessage) {
      statusMessage.textContent = message;
    }
    if (lastCheckInfo) {
      let infoText = "";
      if (duration !== null) {
        infoText += `Last check took ${duration.toFixed(2)}s. `;
      }
      if (updatesCount !== null) {
        if (updatesCount > 0) {
          infoText += `${updatesCount} update(s) found.`;
        } else {
          infoText += `No new updates.`;
        }
      }
      lastCheckInfo.textContent = infoText.trim();
    }
  }

  // Load last check stats on popup open
  async function loadLastCheckStats() {
    try {
      const data = await browser.storage.local.get('lastCheckStats');
      if (data.lastCheckStats) {
        const { duration, checkedAt, updatesFound, status } = data.lastCheckStats;
        let displayStatus = status || "Previous check status unavailable.";
        // Avoid showing "Processing..." or "Starting checks..." if that was the last stored status
        if (displayStatus.toLowerCase().includes("processing...") || displayStatus.toLowerCase().includes("starting checks...")) {
            displayStatus = "Ready. Click button to check.";
        }
        updateDisplay(displayStatus, duration, updatesFound);
        if (checkedAt) {
            const lastCheckedDate = new Date(checkedAt);
            if (lastCheckInfo && duration === null && updatesFound === null) { // Only if not already set by updateDisplay
                 lastCheckInfo.textContent = `Last checked: ${lastCheckedDate.toLocaleString()}`;
            } else if (lastCheckInfo && lastCheckInfo.textContent) {
                 lastCheckInfo.textContent += ` (at ${lastCheckedDate.toLocaleTimeString()})`;
            } else if (lastCheckInfo) {
                 lastCheckInfo.textContent = `Last checked: ${lastCheckedDate.toLocaleString()}`;
            }
        }
      } else {
        updateDisplay('Ready. Click button to check.');
      }
    } catch (e) {
      console.error("Error loading last check stats:", e);
      updateDisplay('Error loading status.');
    }
    checkAndUpdateViewChaptersButtonVisibility(); // Also update button based on stored updates
  }

  // --- Event Listeners ---
  if (checkManhwaButton) {
    checkManhwaButton.addEventListener('click', async () => {
      updateDisplay('Checking... please wait.');
      if (viewNewChaptersButton) viewNewChaptersButton.style.display = 'none'; // Hide while checking
      try {
        // No longer relying on direct response for final status here
        // Background script will send 'fullCheckCompleted'
        browser.runtime.sendMessage({ command: "checkManhwa" });
        // The UI will be updated by the message listener below.
      } catch (error) {
        updateDisplay('Error initiating check: ' + error.message);
        checkAndUpdateViewChaptersButtonVisibility();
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
      const data = await browser.storage.local.get(['newChapterUpdates', 'lastCheckStats']);
      const updates = data.newChapterUpdates || [];
      
      if (updates.length > 0) {
        viewNewChaptersButton.style.display = 'block';
        viewNewChaptersButton.textContent = `View ${updates.length} New Chapter(s)`;
      } else {
        // If no newChapterUpdates, check lastCheckStats to see if it was a successful check with 0 updates
        if (data.lastCheckStats && data.lastCheckStats.updatesFound === 0 && data.lastCheckStats.status && !data.lastCheckStats.status.toLowerCase().includes("error")) {
             viewNewChaptersButton.style.display = 'none'; // Explicitly hide if last check was successful with 0 updates
        } else if (!data.lastCheckStats) { // No stats at all, probably first run or cleared
            viewNewChaptersButton.style.display = 'none';
        }
        // Otherwise, keep its current state (might be hidden by default or from a previous failed check)
      }
    } catch (e) {
      console.error("Error updating 'View New Chapters' button:", e);
      viewNewChaptersButton.style.display = 'none'; // Hide on error
    }
  }

  // Listen for messages from the background script
  browser.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.source === "background") { // Ensure message is from background
        if (request.command === "updateCheckStatus") {
            // Display ongoing status updates from the background script
            updateDisplay(request.status);
        } else if (request.command === "fullCheckCompleted") {
            // Display final status, duration, and updates count
            updateDisplay(request.status, request.duration, request.newUpdatesCount);
            checkAndUpdateViewChaptersButtonVisibility(); // Re-check button visibility based on final result
        }
    }
    // return true; // If you need to send an async response from here (not currently needed)
  });

  // Initial load
  loadLastCheckStats();
  // checkAndUpdateViewChaptersButtonVisibility(); // Called within loadLastCheckStats

}); 