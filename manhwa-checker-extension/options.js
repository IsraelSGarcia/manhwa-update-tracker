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

    // New Data Management Elements
    const exportManhwaListButton = document.getElementById('exportManhwaListButton');
    const importManhwaListFile = document.getElementById('importManhwaListFile');
    const deleteAllManhwaButton = document.getElementById('deleteAllManhwaButton');
    const dataManagementStatus = document.getElementById('dataManagementStatus');

    // New Bookmark Import (on Options page) Elements
    const importFromBookmarkFolderSetupButton = document.getElementById('importFromBookmarkFolderSetupButton');
    const bookmarkImportSection = document.getElementById('bookmarkImportSection');
    const bookmarkFolderImportSelect = document.getElementById('bookmarkFolderImportSelect');
    const executeBookmarkFolderImportButton = document.getElementById('executeBookmarkFolderImportButton');
    const cancelBookmarkFolderImportButton = document.getElementById('cancelBookmarkFolderImportButton');
    const bookmarkImportStatus = document.getElementById('bookmarkImportStatus');

    let editingManhwaId = null;

    // --- Event Listeners ---
    manhwaForm.addEventListener('submit', handleFormSubmit);
    cancelEditButton.addEventListener('click', resetForm);
    userProgressTypeField.addEventListener('change', toggleUserProgressFields);

    // New Data Management Listeners
    if (exportManhwaListButton) exportManhwaListButton.addEventListener('click', handleExportManhwaList);
    if (importManhwaListFile) importManhwaListFile.addEventListener('change', handleImportManhwaList);
    if (deleteAllManhwaButton) deleteAllManhwaButton.addEventListener('click', handleDeleteAllManhwa);

    // New Bookmark Import (on Options page) Listeners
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

    // --- Functions ---
    function toggleUserProgressFields() {
        localStorageKeyDiv.style.display = userProgressTypeField.value === 'localStorage' ? 'block' : 'none';
        // Add similar logic if other userProgress types are added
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
            id: editingManhwaId || Date.now().toString(), // Use existing ID if editing, else generate new
            title,
            url,
            lastReadChapter,
            siteConfig: {
                latestChapterSelector,
                userProgress: {
                    type: userProgressType,
                    key: userProgressType === 'localStorage' ? userProgressKey : undefined
                    // cssSelector: userProgressType === 'cssSelector' ? userProgressCssSelector : undefined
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
        console.log("[OptionsPage] Manhwa list saved to local storage.");
        resetForm();
        loadManhwaList();
    }

    async function getStoredManhwaList() {
        const data = await browser.storage.local.get('manhwaList');
        return data.manhwaList || [];
    }

    async function loadManhwaList() {
        const manhwaList = await getStoredManhwaList();
        manhwaListContainer.innerHTML = ''; // Clear existing list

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

        // Add event listeners for new buttons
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
            toggleUserProgressFields(); // Update visibility based on loaded type
            
            titleField.focus();
        }
    }

    async function handleDeleteManhwa(event) {
        const idToDelete = event.target.dataset.id;
        if (confirm('Are you sure you want to delete this manhwa entry?')) {
            let currentList = await getStoredManhwaList();
            currentList = currentList.filter(m => m.id !== idToDelete);
            await browser.storage.local.set({ manhwaList: currentList });
            console.log("[OptionsPage] Manhwa list updated in local storage after delete.");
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
        userProgressTypeField.value = 'none'; // Reset dropdown
        toggleUserProgressFields(); // Reset conditional field visibility
    }

    // --- New Bookmark Import (on Options page) Functions ---
    function setupBookmarkFolderImport() {
        if (!bookmarkImportSection || !importFromBookmarkFolderSetupButton || !bookmarkFolderImportSelect || !executeBookmarkFolderImportButton) return;
        if (typeof browser === "undefined" || typeof browser.bookmarks === "undefined") {
            if (dataManagementStatus) dataManagementStatus.textContent = "Bookmarks API is not available on this device/browser.";
            console.warn("[OptionsPage] Bookmarks API not available, cannot setup bookmark import.");
            importFromBookmarkFolderSetupButton.disabled = true;
            return;
        }
        importFromBookmarkFolderSetupButton.disabled = false; // Re-enable if previously disabled
        bookmarkImportSection.style.display = 'block';
        if (bookmarkImportStatus) bookmarkImportStatus.textContent = "Loading folders...";
        executeBookmarkFolderImportButton.disabled = true;

        // Populate the bookmarkFolderImportSelect dropdown (similar to loadBookmarkFoldersPopup from popup.js)
        browser.bookmarks.getTree().then(tree => {
            bookmarkFolderImportSelect.innerHTML = ''; // Clear
            function populate(bookmarkItem, depth) {
                if (bookmarkItem.type === 'folder') {
                    if (bookmarkItem.id !== 'root________' && 
                        bookmarkItem.id !== 'menu________' && 
                        bookmarkItem.id !== 'toolbar_____' &&
                        bookmarkItem.id !== 'unfiled_____' &&
                        bookmarkItem.id !== 'mobile______' &&
                        bookmarkItem.title) {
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
            tree[0].children.forEach(childNode => populate(childNode, 0));

            if (bookmarkFolderImportSelect.options.length === 0) {
                bookmarkFolderImportSelect.innerHTML = '<option value="">No bookmark folders found</option>';
                if (bookmarkImportStatus) bookmarkImportStatus.textContent = "No bookmark folders found.";
                executeBookmarkFolderImportButton.disabled = true;
            } else {
                if (bookmarkImportStatus) bookmarkImportStatus.textContent = "Select a folder to import from.";
                executeBookmarkFolderImportButton.disabled = false;
            }
        }).catch(e => {
            console.error("[OptionsPage] Error loading bookmark folders for import:", e);
            if (bookmarkImportStatus) bookmarkImportStatus.textContent = "Error loading folders: " + e.message;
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

        bookmarkImportStatus.textContent = "Importing...";
        try {
            const bookmarkItems = await browser.bookmarks.getChildren(folderId);
            let currentManhwaList = await getStoredManhwaList(); // Reads from local
            let importedCount = 0;
            let skippedCount = 0;

            for (const bookmark of bookmarkItems) {
                if (bookmark.url) {
                    if (currentManhwaList.some(item => item.url === bookmark.url)) {
                        skippedCount++;
                        continue;
                    }

                    let prefilledSelector = ""; // Default to empty
                    try {
                        const bookmarkHostname = new URL(bookmark.url).hostname.toLowerCase();
                        if (bookmarkHostname.includes("webtoonscan.com")) {
                            prefilledSelector = "li.wp-manga-chapter a"; // Default for Webtoonscan
                        } 
                        // Add more else if blocks here for other sites like Omega Scans if a reliable selector is found
                        // else if (bookmarkHostname.includes("omegascans.org")) {
                        // prefilledSelector = "YOUR_OMEGASCANS_SELECTOR_HERE"; 
                        // }
                    } catch (e) {
                        console.warn("[OptionsPage] Could not parse hostname from bookmark URL:", bookmark.url, e);
                    }

                    const newEntry = {
                        id: "bm_" + Date.now().toString() + "_" + Math.random().toString(36).substring(2, 7),
                        title: bookmark.title || new URL(bookmark.url).hostname, // Fallback to hostname if title is empty
                        url: bookmark.url,
                        lastReadChapter: 0,
                        siteConfig: { 
                            latestChapterSelector: prefilledSelector, 
                            userProgress: { type: "none" } 
                        }
                    };
                    currentManhwaList.push(newEntry);
                    importedCount++;
                }
            }

            if (importedCount > 0) {
                await browser.storage.local.set({ manhwaList: currentManhwaList });
                loadManhwaList(); // Refresh the main list display
                bookmarkImportStatus.textContent = `Imported ${importedCount} new series. Skipped ${skippedCount} (already exist). Remember to add CSS selectors!`;
                console.log("[OptionsPage] Imported from bookmarks to local storage.");
            } else if (skippedCount > 0 && importedCount === 0) {
                bookmarkImportStatus.textContent = `No new series to import. ${skippedCount} from this folder are already tracked.`;
            } else {
                bookmarkImportStatus.textContent = "No new series found in the selected bookmark folder to import.";
            }
            // Optionally hide the import section after completion
            // bookmarkImportSection.style.display = 'none'; 
        } catch (e) {
            console.error("[OptionsPage] Error importing from bookmark folder:", e);
            bookmarkImportStatus.textContent = "Error during import: " + e.message;
        }
    }

    // --- New Data Management Functions ---
    async function handleExportManhwaList() {
        if (!dataManagementStatus) return;
        try {
            const manhwaList = await getStoredManhwaList(); // Uses local storage
            if (manhwaList.length === 0) {
                dataManagementStatus.textContent = "List is empty, nothing to export.";
                return;
            }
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
            dataManagementStatus.textContent = `Exported ${manhwaList.length} series to manhwa_checker_data.json.`;
            console.log("[OptionsPage] Manhwa list exported.");
        } catch (e) {
            console.error("[OptionsPage] Error exporting manhwa list:", e);
            dataManagementStatus.textContent = "Error exporting list: " + e.message;
        }
    }

    async function handleImportManhwaList(event) {
        if (!dataManagementStatus || !event.target.files || event.target.files.length === 0) {
            if(dataManagementStatus) dataManagementStatus.textContent = "No file selected or import element not found.";
            return;
        }
        const file = event.target.files[0];
        if (file.type !== 'application/json') {
            dataManagementStatus.textContent = "Invalid file type. Please select a .json file.";
            return;
        }

        const reader = new FileReader();
        reader.onload = async (e) => {
            try {
                const importedList = JSON.parse(e.target.result);
                if (!Array.isArray(importedList)) {
                    throw new Error("Imported JSON is not an array.");
                }
                // Basic validation for each item (can be expanded)
                const isValidList = importedList.every(item => 
                    item && typeof item.title === 'string' && 
                    typeof item.url === 'string' && 
                    (typeof item.lastReadChapter === 'number' || item.lastReadChapter === null) &&
                    item.siteConfig && typeof item.siteConfig.latestChapterSelector === 'string'
                );
                if (!isValidList) {
                    throw new Error("Imported data has invalid structure for one or more items.");
                }

                if (confirm(`This will REPLACE your current list with ${importedList.length} series from the file. Are you sure?`)) {
                    await browser.storage.local.set({ manhwaList: importedList });
                    loadManhwaList(); // Refresh the displayed list
                    dataManagementStatus.textContent = `Successfully imported ${importedList.length} series.`;
                    console.log("[OptionsPage] Manhwa list imported.");
                } else {
                    dataManagementStatus.textContent = "Import cancelled.";
                }
            } catch (err) {
                console.error("[OptionsPage] Error importing manhwa list:", err);
                dataManagementStatus.textContent = "Error importing file: " + err.message;
            }
        };
        reader.onerror = () => {
            console.error("[OptionsPage] Error reading file for import.");
            dataManagementStatus.textContent = "Error reading file.";
        };
        reader.readAsText(file);
        event.target.value = null; // Reset file input
    }

    async function handleDeleteAllManhwa() {
        if (!dataManagementStatus) return;
        if (confirm("Are you sure you want to delete ALL tracked manhwa series? This cannot be undone!")) {
            try {
                await browser.storage.local.set({ manhwaList: [] }); // Set to empty array
                loadManhwaList(); // Refresh the list display
                dataManagementStatus.textContent = "All tracked series have been deleted.";
                console.log("[OptionsPage] All manhwa series deleted.");
            } catch (e) {
                console.error("[OptionsPage] Error deleting all manhwa series:", e);
                dataManagementStatus.textContent = "Error deleting series: " + e.message;
            }
        } else {
            dataManagementStatus.textContent = "Deletion cancelled.";
        }
    }

    // Initial check for Bookmarks API for the new import button
    if (typeof browser !== "undefined" && typeof browser.bookmarks !== "undefined") {
        // New import button (importFromBookmarkFolderSetupButton) is enabled by default
    } else {
        if (importFromBookmarkFolderSetupButton) {
            importFromBookmarkFolderSetupButton.disabled = true;
            const parent = importFromBookmarkFolderSetupButton.parentElement;
            let msgElem = parent.querySelector('.api-unavailable-msg');
            if (!msgElem) {
                msgElem = document.createElement('span');
                msgElem.className = 'api-unavailable-msg';
                msgElem.textContent = " (Bookmarks API not available)";
                msgElem.style.fontSize = "0.8em";
                msgElem.style.marginLeft = "5px";
                parent.insertBefore(msgElem, importFromBookmarkFolderSetupButton.nextSibling);
            }
        }
    }
}); 