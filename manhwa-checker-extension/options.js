document.addEventListener('DOMContentLoaded', () => {
    const manhwaForm = document.getElementById('manhwaForm');
    const manhwaListContainer = document.getElementById('manhwaListContainer');
    const noManhwaMessage = document.getElementById('noManhwaMessage');
    const formTitle = document.getElementById('formTitle');
    const saveButton = document.getElementById('saveButton');
    const cancelEditButton = document.getElementById('cancelEditButton');

    const manhwaIdField = document.getElementById('manhwaId');
    const titleField = document.getElementById('title');
    const urlField = document.getElementById('url');
    const lastReadChapterField = document.getElementById('lastReadChapter');
    const latestChapterSelectorField = document.getElementById('latestChapterSelector');

    const userProgressTypeField = document.getElementById('userProgressType');
    const localStorageKeyDiv = document.getElementById('localStorageKeyDiv');
    const userProgressKeyField = document.getElementById('userProgressKey');

    const exportManhwaListButton = document.getElementById('exportManhwaListButton');
    const importManhwaListFile = document.getElementById('importManhwaListFile');
    const deleteAllManhwaButton = document.getElementById('deleteAllManhwaButton');
    const dataManagementStatus = document.getElementById('dataManagementStatus');

    // Bookmark Import Elements
    const importFromBookmarkFolderSetupButton = document.getElementById('importFromBookmarkFolderSetupButton');
    const bookmarkImportSection = document.getElementById('bookmarkImportSection');
    const bookmarkFolderImportSelect = document.getElementById('bookmarkFolderImportSelect');
    const executeBookmarkFolderImportButton = document.getElementById('executeBookmarkFolderImportButton');
    const cancelBookmarkFolderImportButton = document.getElementById('cancelBookmarkFolderImportButton');
    const bookmarkImportStatus = document.getElementById('bookmarkImportStatus');

    let editingManhwaId = null;

    manhwaForm.addEventListener('submit', handleFormSubmit);
    cancelEditButton.addEventListener('click', resetForm);
    userProgressTypeField.addEventListener('change', toggleUserProgressFields);

    if (exportManhwaListButton) exportManhwaListButton.addEventListener('click', handleExportManhwaList);
    if (importManhwaListFile) importManhwaListFile.addEventListener('change', handleImportManhwaList);
    if (deleteAllManhwaButton) deleteAllManhwaButton.addEventListener('click', handleDeleteAllManhwa);

    // Bookmark Import Listeners
    if (importFromBookmarkFolderSetupButton) {
        importFromBookmarkFolderSetupButton.addEventListener('click', setupBookmarkFolderImport);
    }
    if (executeBookmarkFolderImportButton) {
        executeBookmarkFolderImportButton.addEventListener('click', executeImportFromSelectedBookmarkFolder);
    }
    if (cancelBookmarkFolderImportButton) {
        cancelBookmarkFolderImportButton.addEventListener('click', () => {
            if (bookmarkImportSection) bookmarkImportSection.style.display = 'none';
            if (bookmarkImportStatus) bookmarkImportStatus.textContent = '';
        });
    }

    loadManhwaList();
    // Initial check for Bookmarks API for the import button
    if (typeof browser !== "undefined" && typeof browser.bookmarks !== "undefined") {
        if(importFromBookmarkFolderSetupButton) importFromBookmarkFolderSetupButton.disabled = false;
    } else {
        if (importFromBookmarkFolderSetupButton) {
            importFromBookmarkFolderSetupButton.disabled = true;
            if (dataManagementStatus) dataManagementStatus.textContent = "Bookmark import feature not available in this browser/environment.";
        }
    }

    function toggleUserProgressFields() {
        localStorageKeyDiv.style.display = userProgressTypeField.value === 'localStorage' ? 'block' : 'none';
    }

    async function handleFormSubmit(event) {
        event.preventDefault();

        const title = titleField.value.trim();
        const url = urlField.value.trim();
        const lastReadChapter = parseFloat(lastReadChapterField.value) || 0;
        const latestChapterSelector = latestChapterSelectorField.value.trim();
        const userProgressType = userProgressTypeField.value;
        const userProgressKey = userProgressKeyField.value.trim();

        if (!title || !url || !latestChapterSelector) {
            alert('Please fill in Title, URL, and Latest Chapter Selector.');
            return;
        }

        const newManhwa = {
            id: editingManhwaId || Date.now().toString(),
            title,
            url,
            lastReadChapter,
            siteConfig: {
                latestChapterSelector,
                userProgress: {
                    type: userProgressType,
                    key: userProgressType === 'localStorage' ? userProgressKey : undefined
                }
            }
        };

        let currentList = await getStoredManhwaList();
        if (editingManhwaId) {
            currentList = currentList.map(m => m.id === editingManhwaId ? newManhwa : m);
        } else {
            currentList.push(newManhwa);
        }

        await browser.storage.local.set({ manhwaList: currentList });
        resetForm();
        loadManhwaList();
    }

    async function getStoredManhwaList() {
        const data = await browser.storage.local.get('manhwaList');
        return data.manhwaList || [];
    }

    async function loadManhwaList() {
        const manhwaList = await getStoredManhwaList();
        manhwaListContainer.innerHTML = '';

        if (manhwaList.length === 0) {
            noManhwaMessage.style.display = 'block';
            return;
        }
        noManhwaMessage.style.display = 'none';

        manhwaList.forEach(manhwa => {
            const itemDiv = document.createElement('div');
            itemDiv.classList.add('manhwa-item');
            itemDiv.innerHTML = `
                <h3>${manhwa.title}</h3>
                <p><strong>URL:</strong> <a href="${manhwa.url}" target="_blank">${manhwa.url}</a></p>
                <p><strong>Last Read Chapter:</strong> ${manhwa.lastReadChapter}</p>
                <p><strong>Chapter Selector:</strong> ${manhwa.siteConfig.latestChapterSelector}</p>
                ${manhwa.siteConfig.userProgress && manhwa.siteConfig.userProgress.type !== 'none' ? 
                    `<p><strong>Progress Detection:</strong> ${manhwa.siteConfig.userProgress.type}` + 
                    (manhwa.siteConfig.userProgress.key ? ` (Key: ${manhwa.siteConfig.userProgress.key})` : '') + `</p>` 
                    : '<p><strong>Progress Detection:</strong> None</p>'}
                <div class="actions">
                    <button class="edit-btn" data-id="${manhwa.id}">Edit</button>
                    <button class="delete-btn" data-id="${manhwa.id}">Delete</button>
                </div>
            `;
            manhwaListContainer.appendChild(itemDiv);
        });

        document.querySelectorAll('.edit-btn').forEach(button => {
            button.addEventListener('click', handleEditManhwa);
        });
        document.querySelectorAll('.delete-btn').forEach(button => {
            button.addEventListener('click', handleDeleteManhwa);
        });
    }

    async function handleEditManhwa(event) {
        editingManhwaId = event.target.dataset.id;
        const manhwaList = await getStoredManhwaList();
        const manhwaToEdit = manhwaList.find(m => m.id === editingManhwaId);

        if (manhwaToEdit) {
            formTitle.textContent = 'Edit Manhwa';
            saveButton.textContent = 'Save Changes';
            cancelEditButton.style.display = 'inline-block';

            manhwaIdField.value = manhwaToEdit.id;
            titleField.value = manhwaToEdit.title;
            urlField.value = manhwaToEdit.url;
            lastReadChapterField.value = manhwaToEdit.lastReadChapter;
            latestChapterSelectorField.value = manhwaToEdit.siteConfig.latestChapterSelector;
            
            userProgressTypeField.value = manhwaToEdit.siteConfig.userProgress?.type || 'none';
            userProgressKeyField.value = manhwaToEdit.siteConfig.userProgress?.key || '';
            toggleUserProgressFields();
            
            titleField.focus();
        }
    }

    async function handleDeleteManhwa(event) {
        const idToDelete = event.target.dataset.id;
        if (confirm('Are you sure you want to delete this manhwa entry?')) {
            let currentList = await getStoredManhwaList();
            currentList = currentList.filter(m => m.id !== idToDelete);
            await browser.storage.local.set({ manhwaList: currentList });
            loadManhwaList();
        }
    }

    function resetForm() {
        manhwaForm.reset();
        editingManhwaId = null;
        formTitle.textContent = 'Add New Manhwa';
        saveButton.textContent = 'Add Manhwa';
        cancelEditButton.style.display = 'none';
        manhwaIdField.value = '';
        userProgressTypeField.value = 'none';
        toggleUserProgressFields();
    }

    async function handleExportManhwaList() {
        const manhwaList = await getStoredManhwaList();
        if (manhwaList.length === 0) {
            if (dataManagementStatus) dataManagementStatus.textContent = 'No manhwa data to export.';
            return;
        }
        try {
            const jsonData = JSON.stringify(manhwaList, null, 2);
            const blob = new Blob([jsonData], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'manhwa_checker_data.json';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            if (dataManagementStatus) dataManagementStatus.textContent = 'Manhwa list exported successfully!';
        } catch (error) {
            if (dataManagementStatus) dataManagementStatus.textContent = 'Error exporting manhwa list: ' + error.message;
        }
    }

    async function handleImportManhwaList(event) {
        const file = event.target.files[0];
        if (!file) {
            if (dataManagementStatus) dataManagementStatus.textContent = 'No file selected for import.';
            return;
        }
        const reader = new FileReader();
        reader.onload = async (e) => {
            try {
                const importedList = JSON.parse(e.target.result);
                if (!Array.isArray(importedList)) {
                    throw new Error('Imported data is not a valid list.');
                }
                // Basic validation of items (can be more thorough)
                const isValid = importedList.every(item => 
                    item && typeof item.id === 'string' && 
                    typeof item.title === 'string' && 
                    typeof item.url === 'string' &&
                    typeof item.lastReadChapter === 'number' &&
                    item.siteConfig && typeof item.siteConfig.latestChapterSelector === 'string'
                );
                if (!isValid) {
                    throw new Error('Imported data contains invalid items or structure.');
                }
                await browser.storage.local.set({ manhwaList: importedList });
                loadManhwaList();
                if (dataManagementStatus) dataManagementStatus.textContent = 'Manhwa list imported successfully!';
            } catch (error) {
                if (dataManagementStatus) dataManagementStatus.textContent = 'Error importing manhwa list: ' + error.message;
            }
        };
        reader.onerror = () => {
            if (dataManagementStatus) dataManagementStatus.textContent = 'Error reading import file.';
        };
        reader.readAsText(file);
        importManhwaListFile.value = ''; // Reset file input
    }

    async function handleDeleteAllManhwa() {
        if (confirm('Are you sure you want to delete ALL manhwa entries? This action cannot be undone.')) {
            await browser.storage.local.set({ manhwaList: [] });
            loadManhwaList();
            if (dataManagementStatus) dataManagementStatus.textContent = 'All manhwa entries deleted.';
        }
    }

    // --- Bookmark Import Functions ---
    function setupBookmarkFolderImport() {
        if (!bookmarkImportSection || !importFromBookmarkFolderSetupButton || !bookmarkFolderImportSelect || !executeBookmarkFolderImportButton || !bookmarkImportStatus) return;
        
        if (typeof browser === "undefined" || typeof browser.bookmarks === "undefined") {
            if (dataManagementStatus) dataManagementStatus.textContent = "Bookmarks API is not available on this device/browser.";
            importFromBookmarkFolderSetupButton.disabled = true;
            return;
        }
        
        importFromBookmarkFolderSetupButton.disabled = false; 
        bookmarkImportSection.style.display = 'block';
        bookmarkImportStatus.textContent = "Loading folders...";
        executeBookmarkFolderImportButton.disabled = true;
        bookmarkFolderImportSelect.innerHTML = '<option value="">Loading...</option>';

        browser.bookmarks.getTree().then(tree => {
            bookmarkFolderImportSelect.innerHTML = ''; // Clear
            function populate(bookmarkItem, depth) {
                if (bookmarkItem.type === 'folder') {
                    if (bookmarkItem.title && 
                        bookmarkItem.id !== 'root________' &&
                        bookmarkItem.id !== 'menu________' && 
                        bookmarkItem.id !== 'toolbar_____' &&
                        bookmarkItem.id !== 'unfiled_____' &&
                        bookmarkItem.id !== 'mobile______') {
                        const option = document.createElement('option');
                        option.value = bookmarkItem.id;
                        option.textContent = '- '.repeat(depth) + bookmarkItem.title;
                        bookmarkFolderImportSelect.appendChild(option);
                    }
                    if (bookmarkItem.children) {
                        for (const child of bookmarkItem.children) {
                            populate(child, depth + 1);
                        }
                    }
                }
            }
            
            if (tree[0] && tree[0].children) {
                 tree[0].children.forEach(childNode => {
                    populate(childNode, 0);
                });
            }

            if (bookmarkFolderImportSelect.options.length === 0) {
                bookmarkFolderImportSelect.innerHTML = '<option value="">No bookmark folders found</option>';
                bookmarkImportStatus.textContent = "No usable bookmark folders found.";
                executeBookmarkFolderImportButton.disabled = true;
            } else {
                bookmarkImportStatus.textContent = "Select a folder to import from.";
                executeBookmarkFolderImportButton.disabled = false;
            }
        }).catch(e => {
            bookmarkImportStatus.textContent = "Error loading folders: " + e.message;
            bookmarkFolderImportSelect.innerHTML = '<option value="">Error</option>';
            executeBookmarkFolderImportButton.disabled = true;
        });
    }

    async function executeImportFromSelectedBookmarkFolder() {
        if (!bookmarkFolderImportSelect || !bookmarkImportStatus) return;
        const folderId = bookmarkFolderImportSelect.value;
        if (!folderId) {
            bookmarkImportStatus.textContent = "Please select a folder.";
            return;
        }

        // Get the selected folder name
        const selectedOption = bookmarkFolderImportSelect.options[bookmarkFolderImportSelect.selectedIndex];
        const selectedFolderName = selectedOption ? selectedOption.textContent.replace(/^-*\s*/, '') : "Unknown Folder"; // Clean up leading hyphens/spaces

        bookmarkImportStatus.textContent = "Importing...";
        try {
            const bookmarkItems = await browser.bookmarks.getChildren(folderId);
            let currentManhwaList = await getStoredManhwaList();
            let importedCount = 0;
            let updatedCount = 0;
            let newEntries = [];

            for (const bookmark of bookmarkItems) {
                if (bookmark.url) {
                    const existingEntryIndex = currentManhwaList.findIndex(item => item.url === bookmark.url);
                    
                    let prefilledSelector = "";
                    try {
                        const bookmarkHostname = new URL(bookmark.url).hostname.toLowerCase();
                        if (bookmarkHostname.includes("webtoonscan.com") || bookmarkHostname.includes("mangatx.com")) {
                             prefilledSelector = "li.wp-manga-chapter a";
                        } else if (bookmarkHostname.includes("asurascans.com") || bookmarkHostname.includes("asuracomics.com")) {
                            prefilledSelector = ".chbox a, .epcur a"; 
                        } else if (bookmarkHostname.includes("flamescans.org")) {
                            prefilledSelector = "ul.chapter-list li a";
                        } // Removed mangaforfree.com specific prefill for now
                        // Add more site-specific selectors here if known
                    } catch (e) {
                        // Couldn't parse URL or hostname, selector remains empty
                    }

                    if (existingEntryIndex !== -1) {
                        // Update existing entry - for now, only title if different, and selector if current one is empty
                        let changed = false;
                        if (currentManhwaList[existingEntryIndex].title !== (bookmark.title || new URL(bookmark.url).hostname)) {
                            currentManhwaList[existingEntryIndex].title = bookmark.title || new URL(bookmark.url).hostname;
                            changed = true;
                        }
                        if (!currentManhwaList[existingEntryIndex].siteConfig.latestChapterSelector && prefilledSelector) {
                            currentManhwaList[existingEntryIndex].siteConfig.latestChapterSelector = prefilledSelector;
                            changed = true;
                        }
                        if (changed) updatedCount++;
                    } else {
                        // Add as new entry
                        const newEntry = {
                            id: "bm_" + Date.now().toString() + "_" + Math.random().toString(36).substring(2, 7),
                            title: bookmark.title || new URL(bookmark.url).hostname,
                            url: bookmark.url,
                            lastReadChapter: 0, // Default for new imports
                            siteConfig: { 
                                latestChapterSelector: prefilledSelector, 
                                userProgress: { type: "none" } 
                            },
                            bookmarkFolderId: folderId,
                            bookmarkFolderName: selectedFolderName
                        };
                        currentManhwaList.push(newEntry);
                        importedCount++;
                    }
                }
            }

            await browser.storage.local.set({ manhwaList: currentManhwaList });
            loadManhwaList(); // Refresh the main list display
            
            let statusMsg = "Import complete. ";
            if (importedCount > 0) statusMsg += `Added ${importedCount} new series. `;
            if (updatedCount > 0) statusMsg += `Updated ${updatedCount} existing series. `;
            if (importedCount === 0 && updatedCount === 0) statusMsg = "No new series added or existing series updated from this folder.";
            
            bookmarkImportStatus.textContent = statusMsg;
            // Optionally hide section after import
            // bookmarkImportSection.style.display = 'none'; 

        } catch (e) {
            bookmarkImportStatus.textContent = "Error during import: " + e.message;
        }
    }
}); 