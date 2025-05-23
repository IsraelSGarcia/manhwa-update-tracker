document.addEventListener('DOMContentLoaded', () => {
    const newChaptersContainer = document.getElementById('newChaptersContainer');
    const noNewChaptersContainer = document.getElementById('noNewChaptersContainer');
    const overallCheckStatusDiv = document.getElementById('overallCheckStatus');
    const noManhwaTrackedMessageDiv = document.getElementById('noManhwaTrackedMessage');
    const refreshButton = document.getElementById('refreshChecksButton');

    function createManhwaListHtml(manhwaItems) {
        if (!manhwaItems || manhwaItems.length === 0) {
            return '<p>None in this category.</p>';
        }
        let html = '<ul>';
        manhwaItems.forEach(item => {
            html += `<li>`;
            html += `<a href=\"${item.url}\" target=\"_blank\">${item.title}</a>`;
            if (item.latestChapterOnSite !== null) {
                html += ` - Chapter: ${item.latestChapterOnSite}`;
            }
            html += ` (Last Read: ${item.lastReadChapter || 'N/A'})`;
            html += `</li>`;
        });
        html += '</ul>';
        return html;
    }

    function renderGroupedResults(groupedData) {
        newChaptersContainer.innerHTML = ''; // Clear previous results
        noNewChaptersContainer.innerHTML = ''; // Clear previous results

        if (!groupedData || (!groupedData.newChaptersByFolder && !groupedData.noNewChaptersByFolder)) {
            newChaptersContainer.innerHTML = '<p>No check results available. Run a check from the extension popup.</p>';
            return;
        }

        let hasAnyNewChapters = false;
        if (groupedData.newChaptersByFolder && Object.keys(groupedData.newChaptersByFolder).length > 0) {
            for (const folderName in groupedData.newChaptersByFolder) {
                const items = groupedData.newChaptersByFolder[folderName];
                if (items && items.length > 0) {
                    hasAnyNewChapters = true;
                    const folderDiv = document.createElement('div');
                    folderDiv.className = 'folder-group';
                    const title = folderName === '_NoFolder_' ? 'Uncategorized' : folderName;
                    folderDiv.innerHTML = `<h3>${title}</h3>` + createManhwaListHtml(items);
                    newChaptersContainer.appendChild(folderDiv);
                }
            }
        }
        if (!hasAnyNewChapters) {
            newChaptersContainer.innerHTML = '<p>No new chapters found in the last check.</p>';
        }

        let hasAnyNonNew = false;
        if (groupedData.noNewChaptersByFolder && Object.keys(groupedData.noNewChaptersByFolder).length > 0) {
            for (const folderName in groupedData.noNewChaptersByFolder) {
                const items = groupedData.noNewChaptersByFolder[folderName];
                if (items && items.length > 0) {
                    hasAnyNonNew = true;
                    const folderDiv = document.createElement('div');
                    folderDiv.className = 'folder-group';
                    const title = folderName === '_NoFolder_' ? 'Uncategorized' : folderName;
                    folderDiv.innerHTML = `<h3>${title}</h3>` + createManhwaListHtml(items);
                    noNewChaptersContainer.appendChild(folderDiv);
                }
            }
        }
        if (!hasAnyNonNew && !hasAnyNewChapters) { // If no new and no non-new, implies nothing tracked or error
            // This case is handled by the overall status or noManhwaTrackedMessageDiv later
        } else if (!hasAnyNonNew) {
             noNewChaptersContainer.innerHTML = '<p>All tracked manhwa have new chapters or no data.</p>';
        }
    }

    async function loadAndUpdateDisplay() {
        try {
            const data = await browser.storage.local.get(['groupedCheckResults', 'lastCheckStats', 'manhwaList']);
            const manhwaList = data.manhwaList || [];

            if (manhwaList.length === 0) {
                noManhwaTrackedMessageDiv.classList.remove('hidden');
                overallCheckStatusDiv.textContent = 'No manhwa are being tracked.';
                newChaptersContainer.innerHTML = '';
                noNewChaptersContainer.innerHTML = '';
                return;
            } else {
                noManhwaTrackedMessageDiv.classList.add('hidden');
            }

            if (data.lastCheckStats) {
                const { checkedAt, status, duration, updatesFound } = data.lastCheckStats;
                overallCheckStatusDiv.textContent = `Last check: ${new Date(checkedAt).toLocaleString()} - ${status} (${duration.toFixed(2)}s, ${updatesFound} new).`;
            } else {
                overallCheckStatusDiv.textContent = 'No check has been performed yet. Please run a check from the extension popup.';
            }

            if (data.groupedCheckResults) {
                renderGroupedResults(data.groupedCheckResults);
            } else {
                newChaptersContainer.innerHTML = '<p>No grouped results found. Run a check to populate this page.</p>';
                noNewChaptersContainer.innerHTML = '';
            }
        } catch (error) {
            console.error('Error loading data for updates page:', error);
            overallCheckStatusDiv.textContent = 'Error loading check status.';
            newChaptersContainer.innerHTML = '<p>Could not load results.</p>';
        }
    }

    // Listen for messages from the background script (e.g., when a check completes)
    browser.runtime.onMessage.addListener((request, sender, sendResponse) => {
        if (request.command === 'fullCheckCompleted') {
            console.log('Received fullCheckCompleted message in updates.js:', request);
            // Update the display with the new data from the message
            if (request.status && request.duration !== undefined && request.newUpdatesCount !== undefined) {
                 overallCheckStatusDiv.textContent = `Last check: ${new Date().toLocaleString()} - ${request.status} (${request.duration.toFixed(2)}s, ${request.newUpdatesCount} new).`;
            }
            if (request.groupedResults) {
                renderGroupedResults(request.groupedResults);
            }
            // Also, good idea to refresh the manhwaList count in case it changed
            browser.storage.local.get('manhwaList').then(data => {
                const manhwaList = data.manhwaList || [];
                if (manhwaList.length === 0) {
                    noManhwaTrackedMessageDiv.classList.remove('hidden');
                } else {
                    noManhwaTrackedMessageDiv.classList.add('hidden');
                }
            });
        }
    });

    if (refreshButton) {
        refreshButton.addEventListener('click', loadAndUpdateDisplay);
    }

    // Initial load
    loadAndUpdateDisplay();
}); 