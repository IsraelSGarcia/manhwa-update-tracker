document.addEventListener('DOMContentLoaded', () => {
    const updatesListContainer = document.getElementById('updatesListContainer');
    const noUpdatesMessage = document.getElementById('noUpdatesMessage');
    const refreshUpdatesButton = document.getElementById('refreshUpdatesButton');
    const clearUpdatesButton = document.getElementById('clearUpdatesButton');
    const updatesStatus = document.getElementById('updatesStatus');

    async function loadUpdates() {
        if (!updatesListContainer || !noUpdatesMessage || !updatesStatus) {
            // Required HTML elements not found.
            return;
        }

        updatesStatus.textContent = 'Loading updates...';
        try {
            const data = await browser.storage.local.get('newChapterUpdates');
            const updates = data.newChapterUpdates || [];

            updatesListContainer.innerHTML = ''; 

            if (updates.length === 0) {
                noUpdatesMessage.style.display = 'block';
                updatesListContainer.style.display = 'none';
                updatesStatus.textContent = 'No new updates found.';
            } else {
                noUpdatesMessage.style.display = 'none';
                updatesListContainer.style.display = 'block';
                updates.forEach(item => {
                    const itemDiv = document.createElement('div');
                    itemDiv.classList.add('update-item');
                    itemDiv.innerHTML = `
                        <h3><a href="${item.url}" target="_blank" title="Open series page">${item.title}</a></h3>
                        <p>New chapter available: <strong>Ch. ${item.latestChapterOnSite}</strong></p>
                        <p>You last read: Ch. ${item.lastReadChapter}</p>
                        <p><a href="${item.url}" target="_blank">Go to series page &raquo;</a></p>
                    `;
                    updatesListContainer.appendChild(itemDiv);
                });
                updatesStatus.textContent = `${updates.length} series with new chapters.`;
            }
        } catch (e) {
            updatesStatus.textContent = 'Error loading updates: ' + e.message;
            noUpdatesMessage.style.display = 'block';
            updatesListContainer.style.display = 'none';
        }
    }

    async function clearStoredUpdates() {
        if (!updatesStatus) return;
        if (confirm("Are you sure you want to clear this list of new chapter updates? This does not change your 'last read' status for these series.")) {
            updatesStatus.textContent = 'Clearing updates...';
            try {
                await browser.storage.local.set({ newChapterUpdates: [] });
                updatesStatus.textContent = 'Updates list cleared.';
                loadUpdates(); 
            } catch (e) {
                updatesStatus.textContent = 'Error clearing updates: ' + e.message;
            }
        }
    }

    if (refreshUpdatesButton) {
        refreshUpdatesButton.addEventListener('click', loadUpdates);
    }
    if (clearUpdatesButton) {
        clearUpdatesButton.addEventListener('click', clearStoredUpdates);
    }

    loadUpdates();
}); 