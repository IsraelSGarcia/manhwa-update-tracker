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
                    folderContentDiv.style.display = 'none'; // Initially hidden

                    folderToggleButton.addEventListener('click', () => {
                        const isHidden = folderContentDiv.style.display === 'none';
                        folderContentDiv.style.display = isHidden ? 'block' : 'none';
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