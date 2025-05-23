document.addEventListener('DOMContentLoaded', () => {
    const updatesListContainer = document.getElementById('updatesListContainer');
    const noUpdatesMessage = document.getElementById('noUpdatesMessage');
    const refreshUpdatesButton = document.getElementById('refreshUpdatesButton');
    const clearUpdatesButton = document.getElementById('clearUpdatesButton');
    const updatesStatus = document.getElementById('updatesStatus');

    async function loadUpdates() {
        if (!updatesListContainer || !noUpdatesMessage || !updatesStatus) {
            console.error('Required HTML elements for updates page not found.');
            return;
        }

        updatesStatus.textContent = 'Loading updates...';
        updatesStatus.className = 'status-message info';
        updatesStatus.classList.remove('hidden');
        noUpdatesMessage.classList.add('hidden');
        updatesListContainer.classList.remove('hidden');

        try {
            const data = await browser.storage.local.get('newChapterUpdates');
            const updates = data.newChapterUpdates || [];

            updatesListContainer.innerHTML = ''; 

            if (updates.length === 0) {
                noUpdatesMessage.classList.remove('hidden');
                updatesListContainer.classList.add('hidden');
                updatesStatus.textContent = 'No new updates found.';
                updatesStatus.className = 'status-message info'; // Keep info class
            } else {
                noUpdatesMessage.classList.add('hidden');
                updatesListContainer.classList.remove('hidden');

                // Group updates by bookmarkFolderId
                const groupedUpdates = updates.reduce((acc, item) => {
                    const folderId = item.bookmarkFolderId || '__uncategorized__';
                    if (!acc[folderId]) {
                        acc[folderId] = {
                            folderName: item.bookmarkFolderName || 'Other Updates',
                            items: []
                        };
                    }
                    acc[folderId].items.push(item);
                    return acc;
                }, {});

                // Sort folder groups: Uncategorized last, others alphabetically by folderName
                const sortedFolderIds = Object.keys(groupedUpdates).sort((a, b) => {
                    if (a === '__uncategorized__') return 1; // always last
                    if (b === '__uncategorized__') return -1; // always last
                    return groupedUpdates[a].folderName.localeCompare(groupedUpdates[b].folderName);
                });

                for (const folderId of sortedFolderIds) {
                    const group = groupedUpdates[folderId];

                    const folderGroupDiv = document.createElement('div');
                    folderGroupDiv.classList.add('folder-group');

                    const folderToggleButton = document.createElement('button');
                    folderToggleButton.classList.add('folder-toggle');
                    folderToggleButton.textContent = `${group.folderName} (${group.items.length} updates)`;
                    
                    const folderContentDiv = document.createElement('div');
                    folderContentDiv.classList.add('folder-content');
                    folderContentDiv.classList.add('hidden'); // Initially hidden using class

                    folderToggleButton.addEventListener('click', () => {
                        const isHidden = folderContentDiv.classList.contains('hidden');
                        folderContentDiv.classList.toggle('hidden', !isHidden);
                        folderToggleButton.classList.toggle('active', isHidden);
                    });

                    group.items.forEach(item => {
                        const itemDiv = document.createElement('div');
                        itemDiv.classList.add('update-item');
                        itemDiv.innerHTML = `
                            <h3><a href="${item.url}" target="_blank" title="Open series page">${item.title}</a></h3>
                            <p>New chapter available: <strong>Ch. ${item.latestChapterOnSite}</strong></p>
                            <p>You last read: Ch. ${item.lastReadChapter}</p>
                            <p><a href="${item.url}" target="_blank">Go to series page &raquo;</a></p>
                        `;
                        folderContentDiv.appendChild(itemDiv);
                    });

                    folderGroupDiv.appendChild(folderToggleButton);
                    folderGroupDiv.appendChild(folderContentDiv);
                    updatesListContainer.appendChild(folderGroupDiv);
                }
                updatesStatus.textContent = `${updates.length} total series with new chapters.`;
                updatesStatus.className = 'status-message success'; // Success status
                // Consider hiding status after a delay or if there are items
                // setTimeout(() => updatesStatus.classList.add('hidden'), 3000); 
            }
        } catch (e) {
            updatesStatus.textContent = 'Error loading updates: ' + e.message;
            updatesStatus.className = 'status-message error';
            noUpdatesMessage.classList.remove('hidden');
            updatesListContainer.classList.add('hidden');
        }
    }

    async function clearStoredUpdates() {
        if (!updatesStatus) return;
        if (confirm("Are you sure you want to clear this list of new chapter updates? This does not change your 'last read' status for these series.")) {
            updatesStatus.textContent = 'Clearing updates...';
            updatesStatus.className = 'status-message info';
            updatesStatus.classList.remove('hidden');
            try {
                await browser.storage.local.set({ newChapterUpdates: [] });
                updatesStatus.textContent = 'Updates list cleared successfully.';
                updatesStatus.className = 'status-message success';
                loadUpdates(); 
                // Optionally hide status after a delay
                setTimeout(() => updatesStatus.classList.add('hidden'), 3000);
            } catch (e) {
                updatesStatus.textContent = 'Error clearing updates: ' + e.message;
                updatesStatus.className = 'status-message error';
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