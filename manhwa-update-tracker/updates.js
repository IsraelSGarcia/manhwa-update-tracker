document.addEventListener('DOMContentLoaded', () => {
    const naContainer = document.getElementById('naContainer');
    const newChaptersContainer = document.getElementById('newChaptersContainer');
    const noNewChaptersContainer = document.getElementById('noNewChaptersContainer');
    const overallCheckStatusDiv = document.getElementById('overallCheckStatus');
    const lastCheckedAtDiv = document.getElementById('lastCheckedAt');
    const lastCheckDurationDiv = document.getElementById('lastCheckDuration');
    const updatesFoundCountDiv = document.getElementById('updatesFoundCount');
    const environmentInfoDiv = document.getElementById('environmentInfo');
    
    // Track if we're receiving incremental updates (to avoid clearing them at the end)
    let receivingIncrementalUpdates = false;
    // When true, we started a check from this page - never replace list with fullCheckCompleted so UI updates live
    let incrementalCheckInProgress = false;
    // Track the start time of the current check
    let currentCheckStartTime = null;
    
    // Function to clear main sections when a new check starts
    function clearMainSections() {
        if (naContainer) {
            naContainer.innerHTML = '';
        }
        if (newChaptersContainer) {
            newChaptersContainer.innerHTML = '<p>Loading results...</p>';
        }
        if (noNewChaptersContainer) {
            noNewChaptersContainer.innerHTML = '';
        }
    }

    // Function to create HTML for a single manhwa item
    function createManhwaItemHtml(manhwa) {
        const latestChapterDisplay = manhwa.latestChapterOnSite !== null && manhwa.latestChapterOnSite !== undefined
            ? manhwa.latestChapterOnSite
            : 'N/A';
        const lastReadDisplay = manhwa.lastReadChapter !== null && manhwa.lastReadChapter !== undefined
            ? manhwa.lastReadChapter
            : 0;
        return `
            <li id="series-${manhwa.id}" data-series-id="${manhwa.id}">
                <a href="${manhwa.url}" target="_blank">${manhwa.title}</a><br>
                <small class="series-meta">Latest on site: ${latestChapterDisplay} | Last read: ${lastReadDisplay}</small>
            </li>
        `;
    }

    // Function to check if a series has N/A latest chapter
    function hasNAlatestChapter(series) {
        return series.latestChapterOnSite === null || series.latestChapterOnSite === undefined;
    }

    // Function to update main sections with real-time series updates
    function updateMainSectionsWithSeries(seriesUpdate) {
        // Check if series has N/A latest chapter - if so, route to N/A container
        const hasNA = hasNAlatestChapter(seriesUpdate);
        
        // Add checked at timestamp
        const seriesWithTimestamp = {
            ...seriesUpdate,
            checkedAt: seriesUpdate.checkedAt || new Date().toISOString()
        };
        
        if (hasNA) {
            // Add to N/A section (regardless of hasUpdate)
            addSeriesToSection(naContainer, seriesWithTimestamp, 'N/A', 'na');
        } else {
            // Regular series go to New Chapters or No New Chapters based on hasUpdate
            const folderName = seriesUpdate.bookmarkFolderName || '_NoFolder_';
            const displayFolderName = folderName === '_NoFolder_' ? 'Uncategorized' : folderName;
            const hasUpdate = seriesUpdate.hasUpdate;
            
            if (hasUpdate) {
                // Add to New Chapters section
                addSeriesToSection(newChaptersContainer, seriesWithTimestamp, displayFolderName, 'new');
            } else {
                // Add to No New Chapters section  
                addSeriesToSection(noNewChaptersContainer, seriesWithTimestamp, displayFolderName, 'none');
            }
        }
    }

    // Function to add a series to a specific section
    function addSeriesToSection(container, series, folderName, folderIdBase) {
        const safeFolderName = String(folderName).replace(/[^a-zA-Z0-9-_]/g, '_');
        const detailsId = `${folderIdBase}_${safeFolderName}`;
        
        // Find or create the folder details element
        let folderDetails = document.getElementById(detailsId);
        if (!folderDetails) {
            // Create new folder group
            folderDetails = document.createElement('details');
            folderDetails.id = detailsId;
            folderDetails.open = true;
            
            const summary = document.createElement('summary');
            summary.textContent = folderName;
            folderDetails.appendChild(summary);
            
            const ul = document.createElement('ul');
            folderDetails.appendChild(ul);
            
            // Add to container (sorted by folder name)
            insertFolderSorted(container, folderDetails, folderName);
            
            // Clear "no results" message if it exists
            const noResultsMsg = container.querySelector('p');
            if (noResultsMsg && (
                noResultsMsg.textContent.includes('No manhwa with new chapters') ||
                noResultsMsg.textContent.includes('No manhwa without new chapters') ||
                noResultsMsg.textContent.includes('Loading results')
            )) {
                noResultsMsg.remove();
            }
        }
        
        // Add series to the folder's list
        const ul = folderDetails.querySelector('ul');
        if (ul) {
            // Check if this series already exists (by ID) to avoid duplicates
            const existingSeries = ul.querySelector(`li#series-${series.id}`);
            if (!existingSeries) {
                const seriesHtml = createManhwaItemHtml(series);
                ul.insertAdjacentHTML('afterbegin', seriesHtml);
                // Clear "Loading results..." from newChaptersContainer when any section gets its first series
                if (newChaptersContainer) {
                    const loadingP = newChaptersContainer.querySelector('p');
                    if (loadingP && loadingP.textContent.includes('Loading results')) {
                        loadingP.remove();
                    }
                }
                // Force browser to paint so the new row is visible immediately
                requestAnimationFrame(() => {});
            }
        }
    }

    // Function to insert folder in sorted order (N/A sections appear first)
    function insertFolderSorted(container, newFolderDetails, folderName) {
        const existingFolders = Array.from(container.querySelectorAll('details'));
        const firstChild = container.firstElementChild;
        
        // N/A sections should always be first - insert at the very top
        if (folderName === 'N/A') {
            // Check if N/A section already exists
            const existingNA = container.querySelector('details[id*="_N_A_"]');
            
            if (existingNA) {
                // N/A section already exists, don't create a duplicate
                // The series will be added to the existing section
                return;
            }
            
            // Insert N/A section at the very beginning
            if (firstChild) {
                container.insertBefore(newFolderDetails, firstChild);
            } else {
                container.appendChild(newFolderDetails);
            }
            return;
        }
        
        // For non-N/A folders, find the correct position
        // Skip any existing N/A sections at the start
        let startIndex = 0;
        for (let i = 0; i < existingFolders.length; i++) {
            const folderSummary = existingFolders[i].querySelector('summary');
            if (folderSummary && folderSummary.textContent === 'N/A') {
                startIndex = i + 1;
            } else {
                break;
            }
        }
        
        // If no N/A sections exist, start from the beginning
        let insertIndex = existingFolders.length;
        for (let i = startIndex; i < existingFolders.length; i++) {
            const existingFolderName = existingFolders[i].querySelector('summary').textContent;
            if (folderName.localeCompare(existingFolderName) < 0) {
                insertIndex = i;
                break;
            }
        }
        
        if (insertIndex < existingFolders.length) {
            container.insertBefore(newFolderDetails, existingFolders[insertIndex]);
        } else {
            container.appendChild(newFolderDetails);
        }
    }



    // Function to create HTML for a folder group
    function createFolderGroupHtml(folderName, manhwaList, folderIdBase) {
        if (!manhwaList || manhwaList.length === 0) {
            return ''; // No items in this folder
        }
        const safeFolderName = String(folderName).replace(/[^a-zA-Z0-9-_]/g, '_');
        const detailsId = `${folderIdBase}_${safeFolderName}`;

        const itemsHtml = manhwaList.map(createManhwaItemHtml).join('');
        return `
            <details id="${detailsId}" open>
                <summary>${folderName === '_NoFolder_' ? 'Uncategorized' : folderName}</summary>
                <ul>${itemsHtml}</ul>
            </details>
        `;
    }
    
    function displayGroupedResults(groupedData) {
        if (!naContainer || !newChaptersContainer || !noNewChaptersContainer) {
            console.error("Required containers not found in updates.html");
            return;
        }
        
        // Clear all containers
        naContainer.innerHTML = '';
        newChaptersContainer.innerHTML = ''; 
        noNewChaptersContainer.innerHTML = ''; 

        // Collect all N/A series from both sections
        const allNASeries = [];
        const newChaptersRegularFolders = {};
        const noNewChaptersRegularFolders = {};

        // Process New Chapters section
        if (groupedData && groupedData.newChaptersByFolder) {
            Object.keys(groupedData.newChaptersByFolder).forEach(folderName => {
                const seriesList = groupedData.newChaptersByFolder[folderName];
                const naInFolder = [];
                const regularInFolder = [];
                
                seriesList.forEach(series => {
                    if (hasNAlatestChapter(series)) {
                        naInFolder.push(series);
                    } else {
                        regularInFolder.push(series);
                    }
                });
                
                // Add N/A series to the global N/A list
                if (naInFolder.length > 0) {
                    allNASeries.push(...naInFolder);
                }
                
                // Add regular series back to the folder
                if (regularInFolder.length > 0) {
                    newChaptersRegularFolders[folderName] = regularInFolder;
                }
            });
        }

        // Process No New Chapters section
        if (groupedData && groupedData.noNewChaptersByFolder) {
            Object.keys(groupedData.noNewChaptersByFolder).forEach(folderName => {
                const seriesList = groupedData.noNewChaptersByFolder[folderName];
                const naInFolder = [];
                const regularInFolder = [];
                
                seriesList.forEach(series => {
                    if (hasNAlatestChapter(series)) {
                        naInFolder.push(series);
                    } else {
                        regularInFolder.push(series);
                    }
                });
                
                // Add N/A series to the global N/A list
                if (naInFolder.length > 0) {
                    allNASeries.push(...naInFolder);
                }
                
                // Add regular series back to the folder
                if (regularInFolder.length > 0) {
                    noNewChaptersRegularFolders[folderName] = regularInFolder;
                }
            });
        }

        // Display N/A section first (above everything)
        if (allNASeries.length > 0) {
            const naFolderHtml = createFolderGroupHtml('N/A', allNASeries, 'na');
            if (naFolderHtml) {
                naContainer.innerHTML = naFolderHtml;
            }
        } else {
            naContainer.innerHTML = '<p>No series with N/A latest chapter found.</p>';
        }

        // Display New Chapters section (without N/A series)
        let hasNewChapters = false;
        const sortedNewFolders = Object.keys(newChaptersRegularFolders).sort();
        if (sortedNewFolders.length > 0) {
            const htmlParts = [];
            sortedNewFolders.forEach(folderName => {
                const folderHtml = createFolderGroupHtml(folderName, newChaptersRegularFolders[folderName], 'new');
                if (folderHtml) {
                    htmlParts.push(folderHtml);
                    hasNewChapters = true;
                }
            });
            if (htmlParts.length > 0) {
                newChaptersContainer.innerHTML = htmlParts.join('');
            }
        }
        if (!hasNewChapters) {
            newChaptersContainer.innerHTML = '<p>No manhwa with new chapters found in the last check.</p>';
        }

        // Display No New Chapters section (without N/A series)
        let hasNoNewChapters = false;
        const sortedNoNewFolders = Object.keys(noNewChaptersRegularFolders).sort();
        if (sortedNoNewFolders.length > 0) {
            const htmlParts = [];
            sortedNoNewFolders.forEach(folderName => {
                const folderHtml = createFolderGroupHtml(folderName, noNewChaptersRegularFolders[folderName], 'none');
                if (folderHtml) {
                    htmlParts.push(folderHtml);
                    hasNoNewChapters = true;
                }
            });
            if (htmlParts.length > 0) {
                noNewChaptersContainer.innerHTML = htmlParts.join('');
            }
        }
        if (!hasNoNewChapters) {
            noNewChaptersContainer.innerHTML = '<p>No manhwa without new chapters found in the last check, or all had updates.</p>'; 
        }
    }

    function updateOverallStatus(stats, skipTimestampUpdate = false) {
        if (!stats) return;
        console.log("[updates.js] updateOverallStatus called with stats:", JSON.parse(JSON.stringify(stats)));

        if (overallCheckStatusDiv) overallCheckStatusDiv.textContent = stats.status || "Status not available.";
        
        // Only update timestamp if:
        // 1. We're not skipping it (for initial load when check might be in progress)
        // 2. We're not tracking a current check (to avoid overwriting with old data)
        // 3. OR we're explicitly updating it (skipTimestampUpdate = false and currentCheckStartTime exists)
        if (!skipTimestampUpdate) {
            if (lastCheckedAtDiv && currentCheckStartTime) {
                // Use the current check start time if we're tracking a check
                lastCheckedAtDiv.textContent = new Date(currentCheckStartTime).toLocaleString();
            } else if (lastCheckedAtDiv && !currentCheckStartTime) {
                // Only use stats timestamp if we're not tracking a current check
                lastCheckedAtDiv.textContent = stats.checkedAt ? new Date(stats.checkedAt).toLocaleString() : "Never";
            }
        }
        
        if (lastCheckDurationDiv) lastCheckDurationDiv.textContent = stats.duration ? `${stats.duration.toFixed(2)} seconds` : "Unknown";
        if (updatesFoundCountDiv) updatesFoundCountDiv.textContent = stats.updatesFound !== undefined ? stats.updatesFound : "0";
        
        if (environmentInfoDiv) {
            console.log("[updates.js] environmentInfoDiv found.");
            if (stats.deviceEnvironment && stats.historySourceUsedGlobal) {
                const envText = `Environment: ${stats.deviceEnvironment}. History Source: ${stats.historySourceUsedGlobal}.`;
                console.log("[updates.js] Setting environmentInfoDiv text to:", envText);
                environmentInfoDiv.textContent = envText;
                environmentInfoDiv.style.display = 'block';
            } else {
                console.log("[updates.js] deviceEnvironment or historySourceUsedGlobal missing in stats. Setting default text.");
                environmentInfoDiv.textContent = 'Environment info not available.';
                environmentInfoDiv.style.display = 'block';
            }
        } else {
            console.warn("[updates.js] environmentInfoDiv NOT found in updates.html!");
        }
    }

    // Track if we've loaded initial data (to know if we should skip timestamp on initial load)
    let initialDataLoaded = false;
    
    browser.storage.local.get(['groupedCheckResults', 'lastCheckStats']).then(data => {
        if (data.groupedCheckResults) {
            displayGroupedResults(data.groupedCheckResults);
        }
        if (data.lastCheckStats) {
            // Check if status indicates a check is in progress
            const statusIndicatesActiveCheck = data.lastCheckStats.status && 
                (data.lastCheckStats.status.includes("Checking") || 
                 data.lastCheckStats.status.includes("Processing") ||
                 data.lastCheckStats.status.includes("Starting"));
            
            // Skip timestamp update on initial load if status suggests a check is active
            // We'll update it when we receive the first seriesUpdateChecked or updateCheckStatus message
            updateOverallStatus(data.lastCheckStats, statusIndicatesActiveCheck);
        } else {
             naContainer.innerHTML = '';
             newChaptersContainer.innerHTML = '<p>No check results available yet. Run a check via the extension popup.</p>';
             noNewChaptersContainer.innerHTML = ''; // Clear this too if no stats
        }
        initialDataLoaded = true;
    }).catch(error => {
        console.error("Error loading data from storage:", error);
        if (overallCheckStatusDiv) overallCheckStatusDiv.textContent = "Error loading results.";
        naContainer.innerHTML = '';
        newChaptersContainer.innerHTML = '<p>Error loading results.</p>';
        noNewChaptersContainer.innerHTML = '';
        initialDataLoaded = true;
    });

    browser.runtime.onMessage.addListener((request, sender, sendResponse) => {
        if (request.command === "fullCheckCompleted" && request.source === "background") {
            // Never replace the list when we're showing live updates - keep each series as it was added
            // Only use grouped results when we didn't receive any incremental updates (e.g. empty check or page wasn't listening)
            if (request.groupedResults && !incrementalCheckInProgress && !receivingIncrementalUpdates) {
                displayGroupedResults(request.groupedResults);
            }
            // Use the current check start time if we were tracking it, otherwise use the provided time
            const checkTime = currentCheckStartTime || request.checkedAt || new Date().toISOString();
            updateOverallStatus({
                status: request.status,
                checkedAt: checkTime, 
                duration: request.duration,
                updatesFound: request.newUpdatesCount,
                deviceEnvironment: request.deviceEnvironment,
                historySourceUsedGlobal: request.historySourceUsedGlobal
            });
            // Reset flags after check completes
            receivingIncrementalUpdates = false;
            incrementalCheckInProgress = false;
            currentCheckStartTime = null;


        } else if (request.command === "updateCheckStatus" && request.source === "background") {
            if (overallCheckStatusDiv) {
                overallCheckStatusDiv.textContent = request.status;
            }
            
            // Only clear sections on the initial check start, not on per-series progress (e.g. "Checking Title (1/10)...")
            // Progress messages contain " (n/m)" so we clear only when there's no such pattern
            const isInitialStart = request.status && (
                request.status.includes("Starting") ||
                request.status.includes("Processing") ||
                (request.status.includes("Checking") && !/\(\d+\/\d+\)/.test(request.status))
            );
            if (isInitialStart) {
                clearMainSections();
                receivingIncrementalUpdates = false;
                incrementalCheckInProgress = true; // So fullCheckCompleted won't replace the list; we show live updates only
                currentCheckStartTime = new Date().toISOString();
                if (lastCheckedAtDiv) {
                    lastCheckedAtDiv.textContent = new Date(currentCheckStartTime).toLocaleString();
                }
            }
        } else if (request.command === "seriesUpdateChecked" && request.source === "background") {
            // Handle real-time series updates by adding to main sections
            console.log("[updates.js] Received seriesUpdateChecked:", request.seriesUpdate);
            receivingIncrementalUpdates = true; // Mark that we're receiving incremental updates
            
            // If we don't have a check start time yet, this means a check is already in progress
            // (page was opened during an active check). Set the timestamp now.
            if (!currentCheckStartTime && request.seriesUpdate && request.seriesUpdate.checkedAt) {
                currentCheckStartTime = request.seriesUpdate.checkedAt;
                // Update the "Last Checked At" to show the current check's time
                if (lastCheckedAtDiv) {
                    lastCheckedAtDiv.textContent = new Date(currentCheckStartTime).toLocaleString();
                }
            }
            
            if (request.seriesUpdate) {
                updateMainSectionsWithSeries(request.seriesUpdate);
            }
        }
    });
});
