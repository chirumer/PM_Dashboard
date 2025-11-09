// State Management
let scenarios = [];
let currentScenarioIndex = -1;
let currentPage = 'visualization'; // 'visualization', 'analysis', or 'workbench'
let collectionActions = []; // Data collection actions per scenario
let dataSources = []; // Data sources per scenario
let uploadedFiles = [];
let visualizations = []; // Visualizations per scenario
let chatMessages = []; // Chat messages per scenario
let analysisChatMessages = []; // Analysis chat messages per scenario
let tasks = []; // Tasks per scenario
let currentEditingTaskId = null;
let pendingTasksFromAI = null; // Temporarily store AI-generated tasks for approval
let expandedTasks = new Set(); // Track which tasks are expanded
let sentToJira = new Set(); // Track subtasks sent to JIRA (format: "scenarioId-taskId-subtaskIndex")

// DOM Elements - will be initialized after DOM loads
let landingPage, createWorkItemBox, dialogOverlay, dialogContent;
let workItemDescriptionInput, cancelBtn, createBtn, dialogCloseX;
let dashboard, tabsContainer, addTabBtn, fileBtn, fileMenu;
let saveScenarioBtn, loadScenarioBtn, workItemDisplay;
let visualizationBench, analysisBench, workBench, toAnalysisBtn, toVisualizationBtn, toWorkBenchBtn, toAnalysisFromWorkBenchBtn, currentTimeEl;

// Wait for DOM to be fully loaded
document.addEventListener('DOMContentLoaded', function() {
    // Initialize DOM elements
    landingPage = document.getElementById('landing-page');
    createWorkItemBox = document.querySelector('.create-work-item-box');
    dialogOverlay = document.getElementById('dialog-overlay');
    dialogContent = document.getElementById('dialog-content');
    workItemDescriptionInput = document.getElementById('work-item-description');
    cancelBtn = document.getElementById('cancel-btn');
    createBtn = document.getElementById('create-btn');
    dialogCloseX = document.getElementById('dialog-close-x');
    dashboard = document.getElementById('dashboard');
    tabsContainer = document.getElementById('tabs-container');
    addTabBtn = document.getElementById('add-tab-btn');
    fileBtn = document.getElementById('file-btn');
    fileMenu = document.getElementById('file-menu');
    saveScenarioBtn = document.getElementById('save-scenario-btn');
    loadScenarioBtn = document.getElementById('load-scenario-btn');
    workItemDisplay = document.getElementById('work-item-display');
    visualizationBench = document.getElementById('visualization-bench');
    analysisBench = document.getElementById('analysis-bench');
    workBench = document.getElementById('work-bench');
    toAnalysisBtn = document.getElementById('to-analysis-btn');
    toVisualizationBtn = document.getElementById('to-visualization-btn');
    toWorkBenchBtn = document.getElementById('to-workbench-btn');
    toAnalysisFromWorkBenchBtn = document.getElementById('to-analysis-from-workbench-btn');
    currentTimeEl = document.getElementById('current-time');

    // Initialize
    init();
});

function init() {
    setupEventListeners();
    setupVisualizationListeners();
    updateTime();
    setInterval(updateTime, 1000);
}

function setupEventListeners() {
    // Landing page
    createWorkItemBox.addEventListener('click', showDialog);
    
    // Dialog
    cancelBtn.addEventListener('click', hideDialog);
    createBtn.addEventListener('click', createWorkItem);
    dialogCloseX.addEventListener('click', hideDialog);
    dialogOverlay.addEventListener('click', (e) => {
        if (e.target === dialogOverlay) hideDialog();
    });
    
    // Tab management
    addTabBtn.addEventListener('click', showDialog);
    
    // File menu
    fileBtn.addEventListener('click', toggleFileMenu);
    saveScenarioBtn.addEventListener('click', saveScenario);
    loadScenarioBtn.addEventListener('click', loadScenario);
    
    // Close file menu when clicking outside
    document.addEventListener('click', (e) => {
        if (!fileBtn.contains(e.target) && !fileMenu.contains(e.target)) {
            fileMenu.classList.add('hidden');
        }
    });
    
    // Page navigation
    toAnalysisBtn.addEventListener('click', () => navigateToPage('analysis'));
    toVisualizationBtn.addEventListener('click', () => navigateToPage('visualization'));
    toWorkBenchBtn.addEventListener('click', () => navigateToPage('workbench'));
    toAnalysisFromWorkBenchBtn.addEventListener('click', () => navigateToPage('analysis'));
    
    // Workspace description edit
    const editWorkspaceDescBtn = document.getElementById('edit-workspace-desc-btn');
    if (editWorkspaceDescBtn) {
        editWorkspaceDescBtn.addEventListener('click', showWorkspaceDescModal);
    }
}

// Update time display
function updateTime() {
    const now = new Date();
    const options = { 
        month: 'short', 
        day: 'numeric', 
        hour: '2-digit', 
        minute: '2-digit'
    };
    currentTimeEl.textContent = now.toLocaleString('en-US', options);
}

// Dialog Functions
function showDialog() {
    dialogOverlay.classList.remove('hidden');
    workItemDescriptionInput.value = '';
    workItemDescriptionInput.focus();
    
    // Trigger animation
    setTimeout(() => {
        dialogContent.style.opacity = '1';
        dialogContent.style.transform = 'scale(1)';
    }, 10);
}

function hideDialog() {
    dialogContent.style.opacity = '0';
    dialogContent.style.transform = 'scale(0.95)';
    
    setTimeout(() => {
        dialogOverlay.classList.add('hidden');
    }, 200);
}

// Work Item Creation
function createWorkItem() {
    const description = workItemDescriptionInput.value.trim();
    
    if (!description) {
        showNotification('Please enter a description for the workspace.', 'error');
        return;
    }
    
    // Generate AI-like title from description
    const title = generateTitle(description);
    
    // Create new scenario
    const scenario = {
        id: Date.now(),
        title: title,
        description: description
    };
    
    scenarios.push(scenario);
    currentScenarioIndex = scenarios.length - 1;
    
    // Update UI
    hideDialog();
    
    if (landingPage && !landingPage.classList.contains('hidden')) {
        landingPage.classList.add('hidden');
        dashboard.classList.remove('hidden');
    }
    
    renderTabs();
    updateWorkItemDisplay();
    renderCollectionTable();
    renderSourcesTable();
    showNotification('Workspace created successfully!', 'success');
}

// AI-like Title Generation (Enhanced heuristic)
function generateTitle(description) {
    // Clean up description
    description = description.trim();
    
    // Extract first sentence
    let title = description.split(/[.!?]/)[0].trim();
    
    // If first sentence is too long, take first meaningful phrase
    if (title.length > 60) {
        const words = title.split(' ');
        title = words.slice(0, 8).join(' ');
        if (words.length > 8) title += '...';
    }
    
    // If still too short, use default
    if (title.length < 5) {
        title = 'Workspace ' + (scenarios.length + 1);
    }
    
    // Capitalize first letter
    title = title.charAt(0).toUpperCase() + title.slice(1);
    
    // Remove common filler words from the start
    title = title.replace(/^(the|a|an)\s+/i, '');
    title = title.charAt(0).toUpperCase() + title.slice(1);
    
    return title;
}

// Tab Management
function renderTabs() {
    tabsContainer.innerHTML = '';
    
    scenarios.forEach((scenario, index) => {
        const tab = createTab(scenario, index);
        tabsContainer.appendChild(tab);
    });
}

function createTab(scenario, index) {
    const tab = document.createElement('button');
    tab.className = 'tab' + (index === currentScenarioIndex ? ' active' : '');
    tab.dataset.index = index;
    
    const icon = document.createElement('i');
    icon.className = 'fas fa-file-alt text-xs';
    
    const title = document.createElement('span');
    title.className = 'tab-title';
    title.textContent = scenario.title;
    title.title = scenario.title; // Tooltip for full title
    
    const closeBtn = document.createElement('button');
    closeBtn.className = 'tab-close';
    closeBtn.innerHTML = '<i class="fas fa-times"></i>';
    closeBtn.onclick = (e) => {
        e.stopPropagation();
        deleteTab(index);
    };
    
    tab.appendChild(icon);
    tab.appendChild(title);
    tab.appendChild(closeBtn);
    
    tab.addEventListener('click', () => switchToTab(index));
    
    return tab;
}

function switchToTab(index) {
    if (index === currentScenarioIndex) return;
    
    currentScenarioIndex = index;
    renderTabs();
    updateWorkItemDisplay();
    renderCollectionTable();
    renderSourcesTable();
}

function deleteTab(index) {
    const tabTitle = scenarios[index].title;
    
    if (scenarios.length === 1) {
        // If deleting the last tab, go back to landing page
        scenarios.splice(index, 1);
        dashboard.classList.add('hidden');
        landingPage.classList.remove('hidden');
        currentScenarioIndex = -1;
        showNotification(`"${tabTitle}" deleted`, 'info');
        return;
    }
    
    scenarios.splice(index, 1);
    
    // Adjust current index if needed
    if (currentScenarioIndex >= scenarios.length) {
        currentScenarioIndex = scenarios.length - 1;
    } else if (currentScenarioIndex > index) {
        currentScenarioIndex--;
    }
    
    renderTabs();
    updateWorkItemDisplay();
    showNotification(`"${tabTitle}" deleted`, 'info');
}

// Work Item Display
function updateWorkItemDisplay() {
    const displayEl = document.getElementById('workspace-description-display');
    const displayElAnalysis = document.getElementById('workspace-description-display-analysis');
    const displayElWorkBench = document.getElementById('workspace-description-display-workbench');
    
    if (currentScenarioIndex >= 0 && scenarios[currentScenarioIndex]) {
        const description = scenarios[currentScenarioIndex].description;
        if (displayEl) {
            displayEl.textContent = description || 'No description';
        }
        if (displayElAnalysis) {
            displayElAnalysis.textContent = description || 'No description';
        }
        if (displayElWorkBench) {
            displayElWorkBench.textContent = description || 'No description';
        }
    } else {
        if (displayEl) {
            displayEl.textContent = 'No description';
        }
        if (displayElAnalysis) {
            displayElAnalysis.textContent = 'No description';
        }
        if (displayElWorkBench) {
            displayElWorkBench.textContent = 'No description';
        }
    }
}

function updateCurrentScenarioDescription() {
    if (currentScenarioIndex >= 0 && scenarios[currentScenarioIndex]) {
        const descText = document.getElementById('edit-workspace-desc-text')?.value;
        if (descText !== undefined) {
            scenarios[currentScenarioIndex].description = descText;
        }
    }
}

// Show workspace description modal
function showWorkspaceDescModal() {
    if (currentScenarioIndex >= 0 && scenarios[currentScenarioIndex]) {
        const descText = document.getElementById('edit-workspace-desc-text');
        if (descText) {
            descText.value = scenarios[currentScenarioIndex].description;
        }
        showModal('edit-workspace-desc-modal');
    }
}

// Setup workspace description modal
function setupWorkspaceDescModal() {
    const cancelBtn = document.getElementById('cancel-workspace-desc');
    const saveBtn = document.getElementById('save-workspace-desc');
    
    if (cancelBtn) {
        cancelBtn.addEventListener('click', () => {
            closeModal('edit-workspace-desc-modal');
        });
    }
    
    if (saveBtn) {
        saveBtn.addEventListener('click', () => {
            updateCurrentScenarioDescription();
            updateWorkItemDisplay();
            closeModal('edit-workspace-desc-modal');
            showNotification('Workspace description updated!', 'success');
        });
    }
}

// File Menu
function toggleFileMenu() {
    fileMenu.classList.toggle('hidden');
}

function saveScenario() {
    if (scenarios.length === 0) {
        showNotification('No scenarios to save.', 'error');
        return;
    }
    
    const dataStr = JSON.stringify(scenarios, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(dataBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'pm-scenarios-' + new Date().toISOString().split('T')[0] + '.json';
    link.click();
    URL.revokeObjectURL(url);
    
    fileMenu.classList.add('hidden');
    showNotification('Scenarios saved successfully!', 'success');
}

function loadScenario() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json';
    
    input.onchange = (e) => {
        const file = e.target.files[0];
        if (!file) return;
        
        const reader = new FileReader();
        reader.onload = (event) => {
            try {
                const loadedScenarios = JSON.parse(event.target.result);
                
                if (!Array.isArray(loadedScenarios) || loadedScenarios.length === 0) {
                    throw new Error('Invalid scenario file format');
                }
                
                scenarios = loadedScenarios;
                currentScenarioIndex = 0;
                
                landingPage.classList.add('hidden');
                dashboard.classList.remove('hidden');
                
                renderTabs();
                updateWorkItemDisplay();
                showNotification('Scenarios loaded successfully!', 'success');
            } catch (error) {
                showNotification('Error loading scenario file: ' + error.message, 'error');
            }
        };
        reader.readAsText(file);
    };
    
    input.click();
    fileMenu.classList.add('hidden');
}

// Page Navigation
function navigateToPage(targetPage) {
    if (targetPage === currentPage) return;
    
    if (targetPage === 'analysis') {
        if (currentPage === 'visualization') {
            // Moving from visualization to analysis
            visualizationBench.classList.remove('active');
            visualizationBench.classList.add('slide-left');
            analysisBench.classList.add('active');
            analysisBench.classList.remove('translate-x-full');
        } else if (currentPage === 'workbench') {
            // Moving from workbench to analysis
            workBench.classList.remove('active');
            workBench.classList.add('translate-x-full');
            analysisBench.classList.remove('slide-left');
            analysisBench.classList.add('active');
        }
        
        // Print all metadata to console
        console.log('=== Analysis Bench - All Visualization Metadata ===');
        visualizations.forEach((viz, index) => {
            console.log(`\nVisualization ${index + 1} (ID: ${viz.id}):`);
            console.log(`Description: ${viz.description}`);
            console.log(`Type: ${viz.type}`);
            console.log('Metadata:', viz.metadata);
        });
        console.log('=== End of Metadata ===\n');
        
        // Render visualizations in analysis bench
        renderAnalysisVisualizationsTable();
        
        // Check for debug mode and populate tasks if enabled (async)
        checkDebugModeAndPopulateTasks().then(() => {
            // Render tasks after debug population completes
            renderTasksTable();
        });
        
        // Render analysis chat
        renderAnalysisChatMessages();
        
        // Auto-generate task suggestions if there are visualizations and no existing analysis chat
        const scenarioId = scenarios[currentScenarioIndex]?.id;
        if (scenarioId) {
            const vizList = visualizations[scenarioId] || [];
            const existingMessages = analysisChatMessages[scenarioId] || [];
            
            if (vizList.length > 0 && existingMessages.length === 0) {
                // Automatically trigger task generation
                setTimeout(() => {
                    autoGenerateTaskSuggestions();
                }, 500);
            }
        }
    } else if (targetPage === 'visualization') {
        // Moving from analysis to visualization
        analysisBench.classList.remove('active');
        analysisBench.classList.add('translate-x-full');
        visualizationBench.classList.remove('slide-left');
        visualizationBench.classList.add('active');
    } else if (targetPage === 'workbench') {
        // Moving from analysis to workbench
        analysisBench.classList.remove('active');
        analysisBench.classList.add('slide-left');
        workBench.classList.add('active');
        workBench.classList.remove('translate-x-full');
        
        // Render tasks in workbench
        renderWorkBenchTasksTable();
    }
    
    currentPage = targetPage;
}

// Notification System
function showNotification(message, type = 'info') {
    // Remove existing notification if any
    const existing = document.querySelector('.notification');
    if (existing) existing.remove();
    
    const notification = document.createElement('div');
    notification.className = 'notification fixed top-4 right-4 z-50 px-6 py-4 rounded-lg shadow-lg transform transition-all duration-300 translate-x-full';
    
    // Set colors based on type
    const colors = {
        success: 'bg-green-500 text-white',
        error: 'bg-red-500 text-white',
        info: 'bg-blue-500 text-white'
    };
    
    const icons = {
        success: 'fa-check-circle',
        error: 'fa-exclamation-circle',
        info: 'fa-info-circle'
    };
    
    notification.className += ' ' + colors[type];
    notification.innerHTML = `
        <div class="flex items-center gap-3">
            <i class="fas ${icons[type]}"></i>
            <span class="font-medium">${message}</span>
        </div>
    `;
    
    document.body.appendChild(notification);
    
    // Animate in
    setTimeout(() => {
        notification.classList.remove('translate-x-full');
    }, 10);
    
    // Auto remove after 3 seconds
    setTimeout(() => {
        notification.classList.add('translate-x-full');
        setTimeout(() => notification.remove(), 300);
    }, 3000);
}

// Keyboard shortcuts
document.addEventListener('keydown', (e) => {
    // Ctrl/Cmd + S to save
    if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        saveScenario();
    }
    
    // Ctrl/Cmd + O to load
    if ((e.ctrlKey || e.metaKey) && e.key === 'o') {
        e.preventDefault();
        loadScenario();
    }
    
    // Ctrl/Cmd + N for new workspace
    if ((e.ctrlKey || e.metaKey) && e.key === 'n') {
        e.preventDefault();
        showDialog();
    }
    
    // ESC to close dialog
    if (e.key === 'Escape') {
        if (!dialogOverlay.classList.contains('hidden')) {
            hideDialog();
        }
        if (!fileMenu.classList.contains('hidden')) {
            fileMenu.classList.add('hidden');
        }
        closeAllModals();
    }
});

// ==================== VISUALIZATION BENCH FUNCTIONALITY ====================

// Initialize data structures for each scenario
function initializeScenarioData(scenarioId) {
    if (!collectionActions[scenarioId]) {
        collectionActions[scenarioId] = [];
    }
    if (!dataSources[scenarioId]) {
        dataSources[scenarioId] = [];
    }
}

// Setup event listeners for visualization bench
function setupVisualizationListeners() {
    // Data Collection buttons
    const addCollectionBtn = document.getElementById('add-collection-btn');
    const cancelCollectionType = document.getElementById('cancel-collection-type');
    const selectGoogleForm = document.getElementById('select-google-form');
    const selectMeeting = document.getElementById('select-meeting');
    
    // Data Source buttons
    const addSourceBtn = document.getElementById('add-source-btn');
    const cancelSourceType = document.getElementById('cancel-source-type');
    const selectDatabase = document.getElementById('select-database');
    const selectDocuments = document.getElementById('select-documents');
    const selectDescribe = document.getElementById('select-describe');
    const selectGoogleFormResponses = document.getElementById('select-google-form-responses');
    
    // Collection type modal
    if (addCollectionBtn) {
        addCollectionBtn.addEventListener('click', () => showModal('collection-type-modal'));
    }
    if (cancelCollectionType) {
        cancelCollectionType.addEventListener('click', () => closeModal('collection-type-modal'));
    }
    if (selectGoogleForm) {
        selectGoogleForm.addEventListener('click', () => {
            closeModal('collection-type-modal');
            showModal('google-form-modal');
            
            // Set default dates when modal opens
            const today = new Date();
            const todayStr = today.toISOString().split('T')[0];
            const twoDaysLater = new Date();
            twoDaysLater.setDate(today.getDate() + 2);
            const twoDaysLaterStr = twoDaysLater.toISOString().split('T')[0];
            
            document.getElementById('form-start-date').value = todayStr;
            document.getElementById('form-end-date').value = twoDaysLaterStr;
        });
    }
    if (selectMeeting) {
        selectMeeting.addEventListener('click', () => {
            closeModal('collection-type-modal');
            showModal('meeting-modal');
        });
    }
    
    // Source type modal
    if (addSourceBtn) {
        addSourceBtn.addEventListener('click', () => showModal('source-type-modal'));
    }
    if (cancelSourceType) {
        cancelSourceType.addEventListener('click', () => closeModal('source-type-modal'));
    }
    if (selectDatabase) {
        selectDatabase.addEventListener('click', () => {
            closeModal('source-type-modal');
            showModal('database-modal');
        });
    }
    if (selectDocuments) {
        selectDocuments.addEventListener('click', () => {
            closeModal('source-type-modal');
            showModal('documents-modal');
        });
    }
    if (selectDescribe) {
        selectDescribe.addEventListener('click', () => {
            closeModal('source-type-modal');
            showModal('describe-modal');
        });
    }
    if (selectGoogleFormResponses) {
        selectGoogleFormResponses.addEventListener('click', () => {
            closeModal('source-type-modal');
            showModal('google-form-responses-modal');
        });
    }
    
    // Google Form modal
    setupGoogleFormModal();
    
    // Meeting modal
    setupMeetingModal();
    
    // Database modal
    setupDatabaseModal();
    
    // Documents modal
    setupDocumentsModal();
    
    // Describe modal
    setupDescribeModal();
    
    // Google Form Responses modal
    setupGoogleFormResponsesModal();
    
    // Workspace description modal
    setupWorkspaceDescModal();
}

// Setup Google Form modal
function setupGoogleFormModal() {
    const cancelBtn = document.getElementById('cancel-google-form');
    const generateBtn = document.getElementById('generate-form');
    
    // Set default dates when modal elements are available
    const setDefaultDates = () => {
        const startDateInput = document.getElementById('form-start-date');
        const endDateInput = document.getElementById('form-end-date');
        
        if (startDateInput && endDateInput) {
            // Get today's date
            const today = new Date();
            const todayStr = today.toISOString().split('T')[0];
            
            // Get date two days from now
            const twoDaysLater = new Date();
            twoDaysLater.setDate(today.getDate() + 2);
            const twoDaysLaterStr = twoDaysLater.toISOString().split('T')[0];
            
            // Set default values
            startDateInput.value = todayStr;
            endDateInput.value = twoDaysLaterStr;
        }
    };
    
    if (cancelBtn) {
        cancelBtn.addEventListener('click', () => {
            closeModal('google-form-modal');
            clearFormInputs();
        });
    }
    
    if (generateBtn) {
        generateBtn.addEventListener('click', () => {
            const context = document.getElementById('form-context').value;
            const startDate = document.getElementById('form-start-date').value;
            const endDate = document.getElementById('form-end-date').value;
            
            if (!context || !startDate || !endDate) {
                showNotification('Please fill in all fields', 'error');
                return;
            }
            
            const title = generateAITitle(context, 'form');
            // Demo Google Form link for demonstration purposes
            const formLink = 'https://docs.google.com/forms/d/14qWCCudT5Sfpb7Zt8G52aqsc5u3IpkiL4zHkACfkqhE/edit';
            
            const action = {
                id: Date.now(),
                type: 'form',
                title: title,
                startDate: startDate,
                endDate: endDate,
                link: formLink,
                context: context
            };
            
            addCollectionAction(action);
            closeModal('google-form-modal');
            clearFormInputs();
            showNotification('Google Form created successfully!', 'success');
        });
    }
    
    // Set default dates immediately
    setDefaultDates();
}

// Setup Meeting modal
function setupMeetingModal() {
    const cancelBtn = document.getElementById('cancel-meeting');
    const scheduleBtn = document.getElementById('schedule-meeting');
    
    if (cancelBtn) {
        cancelBtn.addEventListener('click', () => {
            closeModal('meeting-modal');
            clearFormInputs();
        });
    }
    
    if (scheduleBtn) {
        scheduleBtn.addEventListener('click', () => {
            const emails = document.getElementById('meeting-emails').value;
            const datetime = document.getElementById('meeting-datetime').value;
            
            if (!emails || !datetime) {
                showNotification('Please fill in all fields', 'error');
                return;
            }
            
            const title = generateAITitle(emails, 'meeting');
            
            const action = {
                id: Date.now(),
                type: 'meeting',
                title: title,
                datetime: datetime,
                recipients: emails.split(',').map(e => e.trim())
            };
            
            addCollectionAction(action);
            closeModal('meeting-modal');
            clearFormInputs();
            showNotification('Meeting scheduled successfully!', 'success');
        });
    }
}

// Setup Database modal
function setupDatabaseModal() {
    const cancelBtn = document.getElementById('cancel-database');
    const connectBtn = document.getElementById('connect-database');
    const dbSelect = document.getElementById('db-select');
    const tablesContainer = document.getElementById('tables-container');
    const tablesCheckboxes = document.getElementById('tables-checkboxes');
    
    // Load databases when modal is shown
    const databaseModal = document.getElementById('database-modal');
    const observer = new MutationObserver(() => {
        if (!databaseModal.classList.contains('hidden')) {
            loadDatabases();
        }
    });
    observer.observe(databaseModal, { attributes: true, attributeFilter: ['class'] });
    
    // When database is selected, load tables
    if (dbSelect) {
        dbSelect.addEventListener('change', async () => {
            const selectedDb = dbSelect.value;
            if (selectedDb) {
                await loadTables(selectedDb);
            } else {
                tablesContainer.classList.add('hidden');
                connectBtn.disabled = true;
            }
        });
    }
    
    if (cancelBtn) {
        cancelBtn.addEventListener('click', () => {
            closeModal('database-modal');
            resetDatabaseModal();
        });
    }
    
    if (connectBtn) {
        connectBtn.addEventListener('click', async () => {
            const selectedDb = dbSelect.value;
            const selectedTables = Array.from(tablesCheckboxes.querySelectorAll('input[type="checkbox"]:checked'))
                .map(cb => cb.value);
            
            if (!selectedDb || selectedTables.length === 0) {
                showNotification('Please select a database and at least one table', 'error');
                return;
            }
            
            try {
                // Send selected tables to server
                const response = await fetch('http://localhost:6001/api/tables/select', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                        database: selectedDb,
                        tables: selectedTables
                    })
                });
                
                if (!response.ok) {
                    const error = await response.json();
                    throw new Error(error.error || 'Failed to connect to database');
                }
                
                const result = await response.json();
                
                // Add to local data sources
                const source = {
                    id: Date.now(),
                    type: 'database',
                    description: `Database: ${selectedDb}`,
                    source: `${selectedDb} (${selectedTables.length} table${selectedTables.length > 1 ? 's' : ''})`,
                    dbName: selectedDb,
                    tables: selectedTables
                };
                
                addDataSource(source);
                closeModal('database-modal');
                resetDatabaseModal();
                showNotification(`Connected to ${selectedTables.length} table${selectedTables.length > 1 ? 's' : ''} successfully!`, 'success');
                
            } catch (error) {
                console.error('Error connecting to database:', error);
                showNotification(error.message || 'Failed to connect to database', 'error');
            }
        });
    }
}

async function loadDatabases() {
    const dbSelect = document.getElementById('db-select');
    if (!dbSelect) return;
    
    try {
        const response = await fetch('http://localhost:6001/api/databases');
        const data = await response.json();
        
        if (data.databases) {
            dbSelect.innerHTML = '<option value="">Select a database...</option>';
            data.databases.forEach(db => {
                const option = document.createElement('option');
                option.value = db;
                option.textContent = db;
                dbSelect.appendChild(option);
            });
        }
    } catch (error) {
        console.error('Error loading databases:', error);
        dbSelect.innerHTML = '<option value="">Error loading databases</option>';
        showNotification('Failed to load databases. Make sure the server is running.', 'error');
    }
}

async function loadTables(database) {
    const tablesContainer = document.getElementById('tables-container');
    const tablesCheckboxes = document.getElementById('tables-checkboxes');
    const connectBtn = document.getElementById('connect-database');
    
    if (!tablesCheckboxes) return;
    
    try {
        const response = await fetch(`http://localhost:6001/api/databases/${database}/tables`);
        const data = await response.json();
        
        if (data.tables) {
            tablesCheckboxes.innerHTML = '';
            data.tables.forEach(table => {
                const div = document.createElement('div');
                div.className = 'flex items-center gap-2';
                div.innerHTML = `
                    <input type="checkbox" id="table-${table}" value="${table}" class="w-4 h-4 text-purple-600 border-gray-300 rounded focus:ring-purple-500">
                    <label for="table-${table}" class="text-sm text-gray-700 cursor-pointer">${table}</label>
                `;
                tablesCheckboxes.appendChild(div);
                
                // Enable connect button when at least one table is selected
                div.querySelector('input').addEventListener('change', () => {
                    const anyChecked = tablesCheckboxes.querySelectorAll('input[type="checkbox"]:checked').length > 0;
                    connectBtn.disabled = !anyChecked;
                });
            });
            
            tablesContainer.classList.remove('hidden');
            connectBtn.disabled = true;
        }
    } catch (error) {
        console.error('Error loading tables:', error);
        showNotification('Failed to load tables', 'error');
    }
}

function resetDatabaseModal() {
    const dbSelect = document.getElementById('db-select');
    const tablesContainer = document.getElementById('tables-container');
    const tablesCheckboxes = document.getElementById('tables-checkboxes');
    const connectBtn = document.getElementById('connect-database');
    
    if (dbSelect) dbSelect.value = '';
    if (tablesCheckboxes) tablesCheckboxes.innerHTML = '';
    if (tablesContainer) tablesContainer.classList.add('hidden');
    if (connectBtn) connectBtn.disabled = true;
}


// Setup Documents modal
function setupDocumentsModal() {
    const cancelBtn = document.getElementById('cancel-documents');
    const uploadBtn = document.getElementById('upload-documents');
    const fileInput = document.getElementById('file-upload');
    const browseBtn = document.getElementById('browse-files');
    const dropZone = document.getElementById('file-drop-zone');
    
    if (cancelBtn) {
        cancelBtn.addEventListener('click', () => {
            closeModal('documents-modal');
            uploadedFiles = [];
            updateFileList();
        });
    }
    
    if (browseBtn) {
        browseBtn.addEventListener('click', () => {
            fileInput.click();
        });
    }
    
    if (fileInput) {
        fileInput.addEventListener('change', (e) => {
            handleFiles(e.target.files);
        });
    }
    
    if (dropZone) {
        dropZone.addEventListener('click', () => {
            fileInput.click();
        });
        
        dropZone.addEventListener('dragover', (e) => {
            e.preventDefault();
            dropZone.classList.add('border-orange-500');
        });
        
        dropZone.addEventListener('dragleave', () => {
            dropZone.classList.remove('border-orange-500');
        });
        
        dropZone.addEventListener('drop', (e) => {
            e.preventDefault();
            dropZone.classList.remove('border-orange-500');
            handleFiles(e.dataTransfer.files);
        });
    }
    
    if (uploadBtn) {
        uploadBtn.addEventListener('click', () => {
            if (uploadedFiles.length === 0) {
                showNotification('Please select files to upload', 'error');
                return;
            }
            
            uploadedFiles.forEach(file => {
                const source = {
                    id: Date.now() + Math.random(),
                    type: 'document',
                    description: `Uploaded document: ${file.name}`,
                    source: file.name,
                    fileSize: file.size,
                    fileType: file.type
                };
                
                addDataSource(source);
            });
            
            closeModal('documents-modal');
            uploadedFiles = [];
            updateFileList();
            showNotification('Documents uploaded successfully!', 'success');
        });
    }
}

function handleFiles(files) {
    uploadedFiles = [...uploadedFiles, ...Array.from(files)];
    updateFileList();
}

function updateFileList() {
    const fileList = document.getElementById('file-list');
    if (!fileList) return;
    
    fileList.innerHTML = '';
    
    uploadedFiles.forEach((file, index) => {
        const fileItem = document.createElement('div');
        fileItem.className = 'flex items-center justify-between p-2 bg-gray-50 rounded-lg';
        fileItem.innerHTML = `
            <div class="flex items-center gap-2">
                <i class="fas fa-file text-gray-400"></i>
                <span class="text-sm text-gray-700">${file.name}</span>
                <span class="text-xs text-gray-500">(${formatFileSize(file.size)})</span>
            </div>
            <button class="text-red-600 hover:text-red-700" onclick="removeFile(${index})">
                <i class="fas fa-times"></i>
            </button>
        `;
        fileList.appendChild(fileItem);
    });
}

function removeFile(index) {
    uploadedFiles.splice(index, 1);
    updateFileList();
}

function formatFileSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

// Setup Describe modal
function setupDescribeModal() {
    const cancelBtn = document.getElementById('cancel-describe');
    const saveBtn = document.getElementById('save-describe');
    
    if (cancelBtn) {
        cancelBtn.addEventListener('click', () => {
            closeModal('describe-modal');
            clearFormInputs();
        });
    }
    
    if (saveBtn) {
        saveBtn.addEventListener('click', () => {
            const text = document.getElementById('describe-text').value;
            
            if (!text) {
                showNotification('Please enter a description', 'error');
                return;
            }
            
            const aiDescription = generateAITitle(text, 'describe');
            const preview = text.length > 50 ? text.substring(0, 50) + '...' : text;
            
            const source = {
                id: Date.now(),
                type: 'description',
                description: aiDescription,
                source: preview,
                fullText: text
            };
            
            addDataSource(source);
            closeModal('describe-modal');
            clearFormInputs();
            showNotification('Description saved successfully!', 'success');
        });
    }
}

// Setup Google Form Responses modal
function setupGoogleFormResponsesModal() {
    const cancelBtn = document.getElementById('cancel-google-form-responses');
    const saveBtn = document.getElementById('save-google-form-responses');
    
    if (cancelBtn) {
        cancelBtn.addEventListener('click', () => {
            closeModal('google-form-responses-modal');
            clearFormInputs();
        });
    }
    
    if (saveBtn) {
        saveBtn.addEventListener('click', async () => {
            const link = document.getElementById('google-form-link').value;
            
            if (!link) {
                showNotification('Please enter a Google Form link', 'error');
                return;
            }
            
            // Basic URL validation
            if (!link.includes('google.com/forms') && !link.includes('docs.google.com')) {
                showNotification('Please enter a valid Google Form or Sheets link', 'error');
                return;
            }
            
            // Show loading notification
            showNotification('Uploading Google Form responses...', 'info');
            
            try {
                // Send to server to download the CSV
                const response = await fetch('http://localhost:6001/api/data-sources', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                        type: 'google-form-responses',
                        description: 'Google Form Responses',
                        source: link
                    })
                });
                
                if (!response.ok) {
                    const error = await response.json();
                    throw new Error(error.error || 'Failed to download Google Form');
                }
                
                const serverSource = await response.json();
                
                // Add to local data sources
                const source = {
                    id: Date.now(),
                    type: 'google-form-responses',
                    description: 'Google Form Responses',
                    source: link,
                    link: link
                };
                
                addDataSource(source);
                closeModal('google-form-responses-modal');
                clearFormInputs();
                showNotification('Google Form responses uploaded successfully!', 'success');
                
            } catch (error) {
                console.error('Error downloading Google Form:', error);
                showNotification(error.message || 'Failed to upload Google Form. Please check the link and try again.', 'error');
            }
        });
    }
}

// Add collection action to table
function addCollectionAction(action) {
    const scenarioId = scenarios[currentScenarioIndex]?.id;
    if (!scenarioId) return;
    
    initializeScenarioData(scenarioId);
    collectionActions[scenarioId].push(action);
    renderCollectionTable();
}

// Add data source to table
function addDataSource(source) {
    const scenarioId = scenarios[currentScenarioIndex]?.id;
    if (!scenarioId) return;
    
    initializeScenarioData(scenarioId);
    dataSources[scenarioId].push(source);
    renderSourcesTable();
}

// Render collection actions table
function renderCollectionTable() {
    const scenarioId = scenarios[currentScenarioIndex]?.id;
    const tbody = document.getElementById('collection-table-body');
    const emptyState = document.getElementById('collection-empty');
    
    if (!tbody || !scenarioId) return;
    
    const actions = collectionActions[scenarioId] || [];
    
    tbody.innerHTML = '';
    
    if (actions.length === 0) {
        emptyState?.classList.remove('hidden');
    } else {
        emptyState?.classList.add('hidden');
        
        actions.forEach(action => {
            const row = document.createElement('tr');
            row.className = 'hover:bg-gray-50';
            
            if (action.type === 'form') {
                row.innerHTML = `
                    <td class="px-4 py-3 text-sm">
                        <a href="${action.link}" target="_blank" class="text-blue-600 hover:text-blue-800 hover:underline">
                            link
                        </a>
                    </td>
                    <td class="px-4 py-3 text-sm text-gray-600">${action.startDate} - ${action.endDate}</td>
                    <td class="px-4 py-3 text-sm">
                        <span class="text-gray-700">${action.title}</span>
                    </td>
                    <td class="px-4 py-3 text-sm">
                        <button onclick="deleteCollectionAction(${action.id})" class="text-blue-600 hover:text-blue-800">
                            <i class="fas fa-trash"></i>
                        </button>
                    </td>
                `;
            } else if (action.type === 'meeting') {
                const dateTime = new Date(action.datetime).toLocaleString();
                const recipients = action.recipients.join(', ');
                row.innerHTML = `
                    <td class="px-4 py-3 text-sm text-gray-900">${action.title}</td>
                    <td class="px-4 py-3 text-sm text-gray-600">${dateTime}</td>
                    <td class="px-4 py-3 text-sm text-gray-600" title="${recipients}">${recipients.length > 40 ? recipients.substring(0, 40) + '...' : recipients}</td>
                    <td class="px-4 py-3 text-sm">
                        <button onclick="deleteCollectionAction(${action.id})" class="text-blue-600 hover:text-blue-800">
                            <i class="fas fa-trash"></i>
                        </button>
                    </td>
                `;
            }
            
            tbody.appendChild(row);
        });
    }
}

// Render data sources table
function renderSourcesTable() {
    const scenarioId = scenarios[currentScenarioIndex]?.id;
    const tbody = document.getElementById('sources-table-body');
    const emptyState = document.getElementById('sources-empty');
    
    if (!tbody || !scenarioId) return;
    
    const sources = dataSources[scenarioId] || [];
    
    tbody.innerHTML = '';
    
    if (sources.length === 0) {
        emptyState?.classList.remove('hidden');
    } else {
        emptyState?.classList.add('hidden');
        
        sources.forEach(source => {
            const row = document.createElement('tr');
            row.className = 'hover:bg-blue-50 cursor-pointer transition-colors';
            row.style.height = '60px';
            row.onclick = () => editDataSource(source.id);
            
            // Check if source has a link (URL)
            const isUrl = source.source && (source.source.startsWith('http://') || source.source.startsWith('https://'));
            const sourceDisplay = isUrl 
                ? `<a href="${source.source}" target="_blank" class="text-blue-600 hover:text-blue-800 hover:underline" onclick="event.stopPropagation()">link</a>`
                : `<span class="font-mono">${source.source}</span>`;
            
            row.innerHTML = `
                <td class="px-4 py-4 text-sm text-gray-900">${source.description}</td>
                <td class="px-4 py-4 text-sm text-gray-600">${sourceDisplay}</td>
                <td class="px-4 py-4 text-sm">
                    <button onclick="event.stopPropagation(); deleteDataSource(${source.id})" class="text-blue-600 hover:text-blue-800">
                        <i class="fas fa-trash"></i>
                    </button>
                </td>
            `;
            
            tbody.appendChild(row);
        });
    }
}

// Delete collection action
window.deleteCollectionAction = function(actionId) {
    const scenarioId = scenarios[currentScenarioIndex]?.id;
    if (!scenarioId) return;
    
    collectionActions[scenarioId] = collectionActions[scenarioId].filter(a => a.id !== actionId);
    renderCollectionTable();
    showNotification('Action deleted', 'info');
};

// Delete data source
window.deleteDataSource = function(sourceId) {
    const scenarioId = scenarios[currentScenarioIndex]?.id;
    if (!scenarioId) return;
    
    dataSources[scenarioId] = dataSources[scenarioId].filter(s => s.id !== sourceId);
    renderSourcesTable();
    showNotification('Data source deleted', 'info');
};

// Edit data source
function editDataSource(sourceId) {
    const scenarioId = scenarios[currentScenarioIndex]?.id;
    if (!scenarioId) return;
    
    const source = dataSources[scenarioId].find(s => s.id === sourceId);
    if (!source) return;
    
    // Show edit modal based on type
    if (source.type === 'database') {
        document.getElementById('db-name').value = source.dbName;
        document.getElementById('db-table').value = source.tableName;
        document.getElementById('db-description').value = source.fullDescription;
        showModal('database-modal');
    } else if (source.type === 'description') {
        document.getElementById('describe-text').value = source.fullText;
        showModal('describe-modal');
    }
    
    // Delete old entry when editing
    dataSources[scenarioId] = dataSources[scenarioId].filter(s => s.id !== sourceId);
}

// Generate AI title
function generateAITitle(text, type) {
    // Simple AI-like title generation
    const words = text.trim().split(/\s+/);
    let title = '';
    
    if (type === 'form') {
        title = 'Survey: ' + words.slice(0, 5).join(' ');
    } else if (type === 'meeting') {
        title = 'Meeting with stakeholders';
    } else if (type === 'database') {
        title = words.slice(0, 6).join(' ');
    } else if (type === 'describe') {
        title = words.slice(0, 8).join(' ');
    }
    
    if (title.length > 60) {
        title = title.substring(0, 60) + '...';
    }
    
    return title || 'Untitled';
}

// Modal helpers
function showModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
        modal.classList.remove('hidden');
    }
}

function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
        modal.classList.add('hidden');
    }
}

function closeAllModals() {
    const modals = [
        'collection-type-modal',
        'google-form-modal',
        'meeting-modal',
        'source-type-modal',
        'database-modal',
        'documents-modal',
        'describe-modal',
        'edit-visualization-modal',
        'edit-workspace-desc-modal',
        'view-chart-modal',
        'view-csv-modal'
    ];
    
    modals.forEach(modalId => closeModal(modalId));
}

function clearFormInputs() {
    // Clear all form inputs
    const inputs = [
        'form-context', 'form-start-date', 'form-end-date',
        'meeting-emails', 'meeting-datetime',
        'db-name', 'db-table', 'db-description',
        'describe-text'
    ];
    
    inputs.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });
    
    const fileInput = document.getElementById('file-upload');
    if (fileInput) fileInput.value = '';
    
    uploadedFiles = [];
    updateFileList();
}

// ==================== VISUALIZATIONS FUNCTIONALITY ====================

let currentEditingVizId = null;

// Initialize visualizations data for each scenario
function initializeVisualizationData(scenarioId) {
    if (!visualizations[scenarioId]) {
        visualizations[scenarioId] = [];
    }
    if (!chatMessages[scenarioId]) {
        chatMessages[scenarioId] = [];
    }
}

// Setup chat interface listeners
function setupChatInterface() {
    const chatInput = document.getElementById('chat-input');
    const sendBtn = document.getElementById('send-chat-btn');
    
    if (!chatInput || !sendBtn) return;
    
    const sendMessage = () => {
        const message = chatInput.value.trim();
        if (!message) return;
        
        addChatMessage('user', message);
        chatInput.value = '';
        
        // Simulate AI response
        setTimeout(() => {
            handleAIResponse(message);
        }, 1000);
    };
    
    sendBtn.addEventListener('click', sendMessage);
    chatInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            sendMessage();
        }
    });
}

// Add chat message
function addChatMessage(sender, message) {
    const scenarioId = scenarios[currentScenarioIndex]?.id;
    if (!scenarioId) return;
    
    initializeVisualizationData(scenarioId);
    
    const chatMsg = {
        id: Date.now(),
        sender: sender, // 'user' or 'ai'
        message: message,
        timestamp: new Date()
    };
    
    chatMessages[scenarioId].push(chatMsg);
    renderChatMessage(chatMsg);
}

// Render chat message
function renderChatMessage(chatMsg) {
    const chatMessagesContainer = document.getElementById('chat-messages');
    if (!chatMessagesContainer) return;
    
    const messageDiv = document.createElement('div');
    messageDiv.className = 'flex gap-3';
    
    if (chatMsg.sender === 'user') {
        messageDiv.innerHTML = `
            <div class="flex-1"></div>
            <div class="flex-1 flex justify-end">
                <div class="bg-purple-600 text-white rounded-lg p-3 shadow-sm max-w-md">
                    <p class="text-sm">${chatMsg.message}</p>
                </div>
            </div>
            <div class="w-8 h-8 rounded-full bg-gray-600 flex items-center justify-center text-white text-sm flex-shrink-0">
                <i class="fas fa-user"></i>
            </div>
        `;
    } else {
        messageDiv.innerHTML = `
            <div class="w-8 h-8 rounded-full bg-purple-600 flex items-center justify-center text-white text-sm flex-shrink-0">
                <i class="fas fa-robot"></i>
            </div>
            <div class="flex-1">
                <div class="bg-white rounded-lg p-3 shadow-sm border border-gray-200 max-w-md">
                    <p class="text-sm text-gray-700">${chatMsg.message}</p>
                </div>
            </div>
            <div class="flex-1"></div>
        `;
    }
    
    chatMessagesContainer.appendChild(messageDiv);
    chatMessagesContainer.scrollTop = chatMessagesContainer.scrollHeight;
}

// Handle AI response
async function handleAIResponse(userMessage) {
    const scenarioId = scenarios[currentScenarioIndex]?.id;
    if (!scenarioId) return;
    
    try {
        // Send message to Python server
        const response = await fetch('http://localhost:6001/api/chat', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ message: userMessage })
        });
        
        if (!response.ok) {
            throw new Error('Server error');
        }
        
        const data = await response.json();
        
        console.log('Server response:', data);
        
        // If a visualization was created, add it to the list
        if (data.visualization) {
            console.log('Visualization received:', data.visualization);
            
            const viz = {
                id: Date.now(),
                description: data.visualization.description,
                type: data.visualization.type,
                data: data.visualization.data || {},
                metadata: data.visualization.metadata || {}  // Include metadata
            };
            
            console.log('Adding visualization to scenario:', scenarioId, viz);
            visualizations[scenarioId].push(viz);
            renderVisualizationsTable();
            renderAnalysisVisualizationsTable();  // Update analysis bench too
        }
        
        // Add AI response to chat
        addChatMessage('ai', data.response);
        
    } catch (error) {
        console.error('Error communicating with server:', error);
        
        // Fallback to local processing if server is not available
        handleAIResponseLocal(userMessage);
    }
}

// Local fallback AI response handler
function handleAIResponseLocal(userMessage) {
    const scenarioId = scenarios[currentScenarioIndex]?.id;
    if (!scenarioId) return;
    
    // Simple AI logic to determine visualization type
    let vizType = 'graph';
    let description = userMessage;
    
    if (userMessage.toLowerCase().includes('calculate') || userMessage.toLowerCase().includes('sum') || userMessage.toLowerCase().includes('average')) {
        vizType = 'calculation';
    } else if (userMessage.toLowerCase().includes('excel') || userMessage.toLowerCase().includes('spreadsheet') || userMessage.toLowerCase().includes('table')) {
        vizType = 'excel';
    } else if (userMessage.toLowerCase().includes('chart') || userMessage.toLowerCase().includes('graph') || userMessage.toLowerCase().includes('plot')) {
        vizType = 'graph';
    }
    
    // Create visualization
    const viz = {
        id: Date.now(),
        description: description,
        type: vizType
    };
    
    visualizations[scenarioId].push(viz);
    renderVisualizationsTable();
    
    // AI response
    const typeIcon = vizType === 'graph' ? '<i class="fas fa-chart-line"></i>' : vizType === 'calculation' ? '<i class="fas fa-calculator"></i>' : '<i class="fas fa-file-excel"></i>';
    const aiResponse = `I've created a ${vizType} visualization for you: "${description}". ${typeIcon} You can edit or delete it from the table above.`;
    
    addChatMessage('ai', aiResponse);
}

// Render visualizations table
function renderVisualizationsTable() {
    const scenarioId = scenarios[currentScenarioIndex]?.id;
    const tbody = document.getElementById('visualizations-table-body');
    const emptyState = document.getElementById('visualizations-empty');
    
    if (!tbody || !scenarioId) return;
    
    const vizList = visualizations[scenarioId] || [];
    
    console.log('Rendering visualizations for scenario:', scenarioId, 'Count:', vizList.length, 'List:', vizList);
    
    tbody.innerHTML = '';
    
    if (vizList.length === 0) {
        emptyState?.classList.remove('hidden');
    } else {
        emptyState?.classList.add('hidden');
        
        vizList.forEach(viz => {
            console.log('Rendering viz:', viz);
            const row = document.createElement('tr');
            row.className = 'hover:bg-purple-50 transition-colors';
            
            // Determine type icon and name
            let typeIcon, typeName;
            if (viz.type === 'graph') {
                typeIcon = '<i class="fas fa-chart-line"></i>';
                typeName = 'Graph';
            } else if (viz.type === 'calculation') {
                typeIcon = '<i class="fas fa-calculator"></i>';
                typeName = 'Calculation';
            } else if (viz.type === 'file') {
                typeIcon = '<i class="fas fa-file-csv"></i>';
                typeName = 'File';
            } else {
                typeIcon = '<i class="fas fa-file-excel"></i>';
                typeName = viz.type.charAt(0).toUpperCase() + viz.type.slice(1);
            }
            
            // Create click to view section based on type
            let clickToViewSection;
            if (viz.type === 'file' && viz.data?.download_url) {
                // For file type, make "click to view" a download link
                const downloadUrl = `http://localhost:6001${viz.data.download_url}`;
                clickToViewSection = `
                    <div class="flex items-center justify-center mt-2 mb-1">
                        <div class="flex-1 max-w-[150px] h-px bg-gradient-to-r from-transparent via-gray-300 to-transparent"></div>
                        <a href="${downloadUrl}" target="_blank" class="px-3 text-xs text-blue-600 hover:text-blue-800 hover:underline italic cursor-pointer transition-all">Click to View</a>
                        <div class="flex-1 max-w-[150px] h-px bg-gradient-to-r from-transparent via-gray-300 to-transparent"></div>
                    </div>
                `;
            } else {
                clickToViewSection = `
                    <div class="flex items-center justify-center mt-2 mb-1">
                        <div class="flex-1 max-w-[150px] h-px bg-gradient-to-r from-transparent via-gray-300 to-transparent"></div>
                        <span class="px-3 text-xs text-gray-400 italic">Click to View</span>
                        <div class="flex-1 max-w-[150px] h-px bg-gradient-to-r from-transparent via-gray-300 to-transparent"></div>
                    </div>
                `;
            }
            
            row.innerHTML = `
                <td class="px-4 py-3 text-sm text-gray-900 align-top">${viz.description}</td>
                <td class="px-4 py-3 text-sm text-gray-600 align-top">
                    <span class="inline-flex items-center gap-1">
                        <span>${typeIcon}</span>
                        <span>${typeName}</span>
                    </span>
                </td>
                <td class="px-4 py-3 text-sm align-top">
                    <div class="flex items-center gap-2">
                        <button onclick="editVisualization(${viz.id})" class="text-blue-600 hover:text-blue-800 transition-colors" title="Edit">
                            <i class="fas fa-edit"></i>
                        </button>
                        <button onclick="deleteVisualization(${viz.id})" class="text-blue-600 hover:text-blue-800 transition-colors" title="Delete">
                            <i class="fas fa-trash"></i>
                        </button>
                    </div>
                </td>
            `;
            
            // Add click to view section as a separate row if needed
            if (viz.type === 'file' && viz.data?.download_url) {
                const downloadUrl = `http://localhost:6001${viz.data.download_url}`;
                const clickRow = document.createElement('tr');
                clickRow.className = '';
                
                // Determine if it's a chart or CSV based on filename or chart_type
                const isChart = viz.data.chart_type === 'pie' || viz.data.filename?.endsWith('.png');
                const sqlQuery = viz.data.sql_query || '';
                
                clickRow.innerHTML = `
                    <td colspan="3" class="px-4 pb-3 pt-1">
                        <div class="flex items-center justify-center">
                            <div class="flex-1 max-w-[150px] h-px bg-gradient-to-r from-transparent via-gray-300 to-transparent"></div>
                            <a href="javascript:void(0)" onclick="viewVisualization('${downloadUrl}', ${isChart}, '${viz.data.filename}', \`${sqlQuery.replace(/`/g, '\\`')}\`)" class="px-3 text-xs text-blue-600 hover:text-blue-800 hover:underline italic cursor-pointer transition-all">Click to View</a>
                            <div class="flex-1 max-w-[150px] h-px bg-gradient-to-r from-transparent via-gray-300 to-transparent"></div>
                        </div>
                    </td>
                `;
                tbody.appendChild(row);
                tbody.appendChild(clickRow);
            } else {
                tbody.appendChild(row);
            }
        });
    }
}

// Render visualizations table in Analysis Bench
function renderAnalysisVisualizationsTable() {
    const scenarioId = scenarios[currentScenarioIndex]?.id;
    const tbody = document.getElementById('analysis-visualizations-table-body');
    const emptyState = document.getElementById('analysis-visualizations-empty');
    
    if (!tbody || !scenarioId) return;
    
    const vizList = visualizations[scenarioId] || [];
    
    console.log('Rendering analysis visualizations for scenario:', scenarioId, 'Count:', vizList.length);
    
    tbody.innerHTML = '';
    
    if (vizList.length === 0) {
        emptyState?.classList.remove('hidden');
    } else {
        emptyState?.classList.add('hidden');
        
        vizList.forEach(viz => {
            const row = document.createElement('tr');
            row.className = 'hover:bg-purple-50 transition-colors';
            
            // Determine type icon and name
            let typeIcon, typeName;
            if (viz.type === 'graph') {
                typeIcon = '<i class="fas fa-chart-line"></i>';
                typeName = 'Graph';
            } else if (viz.type === 'calculation') {
                typeIcon = '<i class="fas fa-calculator"></i>';
                typeName = 'Calculation';
            } else if (viz.type === 'file') {
                typeIcon = '<i class="fas fa-file-csv"></i>';
                typeName = 'File';
            } else {
                typeIcon = '<i class="fas fa-file-excel"></i>';
                typeName = viz.type.charAt(0).toUpperCase() + viz.type.slice(1);
            }
            
            row.innerHTML = `
                <td class="px-4 py-3 text-sm text-gray-900 align-top">${viz.description}</td>
                <td class="px-4 py-3 text-sm text-gray-600 align-top">
                    <span class="inline-flex items-center gap-1">
                        <span>${typeIcon}</span>
                        <span>${typeName}</span>
                    </span>
                </td>
                <td class="px-4 py-3 text-sm align-top">
                    <div class="flex items-center gap-2">
                        <button onclick="viewMetadata(${viz.id})" class="text-purple-600 hover:text-purple-800 transition-colors" title="View Metadata">
                            <i class="fas fa-info-circle"></i>
                        </button>
                        <button onclick="editVisualization(${viz.id})" class="text-blue-600 hover:text-blue-800 transition-colors" title="Edit">
                            <i class="fas fa-edit"></i>
                        </button>
                        <button onclick="deleteVisualization(${viz.id})" class="text-blue-600 hover:text-blue-800 transition-colors" title="Delete">
                            <i class="fas fa-trash"></i>
                        </button>
                    </div>
                </td>
            `;
            
            tbody.appendChild(row);
            
            // Add click to view section if it's a file
            if (viz.type === 'file' && viz.data?.download_url) {
                const downloadUrl = `http://localhost:6001${viz.data.download_url}`;
                const clickRow = document.createElement('tr');
                clickRow.className = '';
                
                const isChart = viz.data.chart_type === 'pie' || viz.data.filename?.endsWith('.png');
                const sqlQuery = viz.data.sql_query || '';
                
                clickRow.innerHTML = `
                    <td colspan="3" class="px-4 pb-3 pt-1">
                        <div class="flex items-center justify-center">
                            <div class="flex-1 max-w-[150px] h-px bg-gradient-to-r from-transparent via-gray-300 to-transparent"></div>
                            <a href="javascript:void(0)" onclick="viewVisualization('${downloadUrl}', ${isChart}, '${viz.data.filename}', \`${sqlQuery.replace(/`/g, '\\`')}\`)" class="px-3 text-xs text-blue-600 hover:text-blue-800 hover:underline italic cursor-pointer transition-all">Click to View</a>
                            <div class="flex-1 max-w-[150px] h-px bg-gradient-to-r from-transparent via-gray-300 to-transparent"></div>
                        </div>
                    </td>
                `;
                tbody.appendChild(clickRow);
            }
        });
    }
}

// Edit visualization
window.editVisualization = function(vizId) {
    const scenarioId = scenarios[currentScenarioIndex]?.id;
    if (!scenarioId) return;
    
    const viz = visualizations[scenarioId].find(v => v.id === vizId);
    if (!viz) return;
    
    currentEditingVizId = vizId;
    
    document.getElementById('edit-viz-description').value = viz.description;
    document.getElementById('edit-viz-type').value = viz.type;
    
    showModal('edit-visualization-modal');
};

// Delete visualization
window.deleteVisualization = function(vizId) {
    const scenarioId = scenarios[currentScenarioIndex]?.id;
    if (!scenarioId) return;
    
    visualizations[scenarioId] = visualizations[scenarioId].filter(v => v.id !== vizId);
    renderVisualizationsTable();
    showNotification('Visualization deleted', 'info');
};

// Setup edit visualization modal
function setupEditVisualizationModal() {
    const cancelBtn = document.getElementById('cancel-edit-viz');
    const saveBtn = document.getElementById('save-edit-viz');
    
    if (cancelBtn) {
        cancelBtn.addEventListener('click', () => {
            closeModal('edit-visualization-modal');
            currentEditingVizId = null;
        });
    }
    
    if (saveBtn) {
        saveBtn.addEventListener('click', () => {
            const scenarioId = scenarios[currentScenarioIndex]?.id;
            if (!scenarioId || !currentEditingVizId) return;
            
            const description = document.getElementById('edit-viz-description').value.trim();
            const type = document.getElementById('edit-viz-type').value;
            
            if (!description) {
                showNotification('Please enter a description', 'error');
                return;
            }
            
            const viz = visualizations[scenarioId].find(v => v.id === currentEditingVizId);
            if (viz) {
                viz.description = description;
                viz.type = type;
            }
            
            renderVisualizationsTable();
            closeModal('edit-visualization-modal');
            currentEditingVizId = null;
            showNotification('Visualization updated successfully!', 'success');
        });
    }
}

// Update switchToTab to render visualizations
const originalSwitchToTab = switchToTab;
switchToTab = function(index) {
    originalSwitchToTab(index);
    renderVisualizationsTable();
    renderChatHistory();
};

// Update createWorkItem to initialize visualizations
const originalCreateWorkItem = createWorkItem;
createWorkItem = function() {
    originalCreateWorkItem();
    renderVisualizationsTable();
    renderChatHistory();
};

// Render chat history when switching tabs
function renderChatHistory() {
    const scenarioId = scenarios[currentScenarioIndex]?.id;
    const chatMessagesContainer = document.getElementById('chat-messages');
    
    if (!chatMessagesContainer || !scenarioId) return;
    
    // Clear current messages (keep initial AI message)
    const messages = chatMessagesContainer.querySelectorAll('.flex.gap-3');
    messages.forEach((msg, index) => {
        if (index > 0) msg.remove(); // Keep the first welcome message
    });
    
    // Render stored messages
    const messages_list = chatMessages[scenarioId] || [];
    messages_list.forEach(msg => {
        renderChatMessage(msg);
    });
}

// Initialize chat interface and edit modal
setTimeout(() => {
    setupChatInterface();
    setupEditVisualizationModal();
    setupViewModals();
    setupTaskModal();
    setupAnalysisChat();
}, 100);

// View visualization function (chart or CSV)
window.viewVisualization = async function(downloadUrl, isChart, filename, sqlQuery = '') {
    if (isChart) {
        // Show chart modal - use view endpoint for inline display
        const viewUrl = downloadUrl.replace('/api/download/', '/api/view/');
        const chartImage = document.getElementById('chart-image');
        const downloadBtn = document.getElementById('download-chart-btn');
        const sqlQueryContainer = document.getElementById('chart-sql-query');
        const sqlQueryPre = sqlQueryContainer.querySelector('pre');
        
        chartImage.src = viewUrl;
        downloadBtn.href = downloadUrl;
        downloadBtn.download = filename;
        
        // Show SQL query if available
        if (sqlQuery && sqlQuery.trim()) {
            sqlQueryPre.textContent = sqlQuery;
            sqlQueryContainer.classList.remove('hidden');
        } else {
            sqlQueryContainer.classList.add('hidden');
        }
        
        showModal('view-chart-modal');
    } else {
        // Fetch and display CSV data - use view endpoint
        const viewUrl = downloadUrl.replace('/api/download/', '/api/view/');
        
        try {
            const response = await fetch(viewUrl);
            const csvText = await response.text();
            
            // Parse CSV
            const rows = csvText.split('\n').filter(row => row.trim());
            const headers = rows[0].split(',').map(h => h.trim());
            const data = rows.slice(1).map(row => row.split(',').map(cell => cell.trim()));
            
            // Create table HTML
            let tableHTML = '<table class="min-w-full divide-y divide-gray-200 border border-gray-300">';
            
            // Headers
            tableHTML += '<thead class="bg-gray-50"><tr>';
            headers.forEach(header => {
                tableHTML += `<th class="px-6 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider border-r border-gray-200">${header}</th>`;
            });
            tableHTML += '</tr></thead>';
            
            // Body
            tableHTML += '<tbody class="bg-white divide-y divide-gray-200">';
            data.forEach((row, idx) => {
                tableHTML += `<tr class="${idx % 2 === 0 ? 'bg-white' : 'bg-gray-50'}">`;
                row.forEach(cell => {
                    tableHTML += `<td class="px-6 py-4 whitespace-nowrap text-sm text-gray-900 border-r border-gray-200">${cell}</td>`;
                });
                tableHTML += '</tr>';
            });
            tableHTML += '</tbody></table>';
            
            // Insert table
            document.getElementById('csv-table-container').innerHTML = tableHTML;
            
            // Show SQL query if available
            const sqlQueryContainer = document.getElementById('csv-sql-section');
            const sqlQueryPre = document.getElementById('csv-sql-query');
            
            if (sqlQuery && sqlQuery.trim()) {
                sqlQueryPre.textContent = sqlQuery;
                sqlQueryContainer.classList.remove('hidden');
            } else {
                sqlQueryContainer.classList.add('hidden');
            }
            
            // Set download button
            const downloadBtn = document.getElementById('download-csv-btn');
            downloadBtn.href = downloadUrl;
            downloadBtn.download = filename;
            
            showModal('view-csv-modal');
        } catch (error) {
            console.error('Error loading CSV:', error);
            showNotification('Error loading CSV file', 'error');
        }
    }
};

// View metadata function
window.viewMetadata = function(vizId) {
    const viz = visualizations.find(v => v.id === vizId);
    
    if (!viz) {
        showNotification('Visualization not found', 'error');
        return;
    }
    
    const metadataContent = document.getElementById('metadata-content');
    
    if (viz.metadata && Object.keys(viz.metadata).length > 0) {
        // Format JSON with indentation
        metadataContent.textContent = JSON.stringify(viz.metadata, null, 2);
    } else {
        metadataContent.textContent = '{\n  "message": "No metadata available for this visualization"\n}';
    }
    
    showModal('view-metadata-modal');
};

// Setup view modals
function setupViewModals() {
    // Chart modal
    const closeChartModal = document.getElementById('close-chart-modal');
    const closeChartBtn = document.getElementById('close-chart-btn');
    
    if (closeChartModal) {
        closeChartModal.addEventListener('click', () => closeModal('view-chart-modal'));
    }
    if (closeChartBtn) {
        closeChartBtn.addEventListener('click', () => closeModal('view-chart-modal'));
    }
    
    // CSV modal
    const closeCsvModal = document.getElementById('close-csv-modal');
    const closeCsvBtn = document.getElementById('close-csv-btn');
    
    if (closeCsvModal) {
        closeCsvModal.addEventListener('click', () => closeModal('view-csv-modal'));
    }
    if (closeCsvBtn) {
        closeCsvBtn.addEventListener('click', () => closeModal('view-csv-modal'));
    }
    
    // Close modals on ESC key
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            closeModal('view-chart-modal');
            closeModal('view-csv-modal');
            closeModal('view-metadata-modal');
            closeModal('task-modal');
            closeModal('approve-tasks-modal');
            closeModal('preflight-modal');
            closeModal('preflight-results-modal');
            closeModal('jira-modal');
        }
    });
    
    // Metadata modal
    const closeMetadataModal = document.getElementById('close-metadata-modal');
    const closeMetadataBtn = document.getElementById('close-metadata-btn');
    const copyMetadataBtn = document.getElementById('copy-metadata-btn');
    
    if (closeMetadataModal) {
        closeMetadataModal.addEventListener('click', () => closeModal('view-metadata-modal'));
    }
    if (closeMetadataBtn) {
        closeMetadataBtn.addEventListener('click', () => closeModal('view-metadata-modal'));
    }
    if (copyMetadataBtn) {
        copyMetadataBtn.addEventListener('click', () => {
            const metadataContent = document.getElementById('metadata-content');
            if (metadataContent) {
                navigator.clipboard.writeText(metadataContent.textContent).then(() => {
                    const originalText = copyMetadataBtn.innerHTML;
                    copyMetadataBtn.innerHTML = '<i class="fas fa-check mr-2"></i>Copied!';
                    setTimeout(() => {
                        copyMetadataBtn.innerHTML = originalText;
                    }, 2000);
                }).catch(err => {
                    console.error('Failed to copy metadata:', err);
                    alert('Failed to copy metadata to clipboard');
                });
            }
        });
    }
    
    // Pre-Flight Test Modal
    const closePreFlightModal = document.getElementById('close-preflight-modal');
    const closePreFlightBtn = document.getElementById('close-preflight-btn');
    const runPreFlightBtn = document.getElementById('run-preflight-btn');
    const loadPassingSample = document.getElementById('load-passing-sample');
    const loadFailingSample = document.getElementById('load-failing-sample');
    
    if (closePreFlightModal) {
        closePreFlightModal.addEventListener('click', () => closeModal('preflight-modal'));
    }
    if (closePreFlightBtn) {
        closePreFlightBtn.addEventListener('click', () => closeModal('preflight-modal'));
    }
    if (runPreFlightBtn) {
        runPreFlightBtn.addEventListener('click', () => {
            console.log('Run Pre-Flight button clicked');
            window.runPreFlightTest();
        });
    }
    if (loadPassingSample) {
        loadPassingSample.addEventListener('click', () => loadPreFlightSample('passing'));
    }
    if (loadFailingSample) {
        loadFailingSample.addEventListener('click', () => loadPreFlightSample('failing'));
    }
    
    // Pre-Flight Results Modal
    const closePreFlightResultsModal = document.getElementById('close-preflight-results-modal');
    const closePreFlightResultsBtn = document.getElementById('close-preflight-results-btn');
    const backToPreFlightTest = document.getElementById('back-to-preflight-test');
    
    if (closePreFlightResultsModal) {
        closePreFlightResultsModal.addEventListener('click', () => closeModal('preflight-results-modal'));
    }
    if (closePreFlightResultsBtn) {
        closePreFlightResultsBtn.addEventListener('click', () => closeModal('preflight-results-modal'));
    }
    if (backToPreFlightTest) {
        backToPreFlightTest.addEventListener('click', () => {
            closeModal('preflight-results-modal');
            showModal('preflight-modal');
        });
    }
    
    // JIRA Modal
    const cancelJira = document.getElementById('cancel-jira');
    const confirmJira = document.getElementById('confirm-jira');
    
    if (cancelJira) {
        cancelJira.addEventListener('click', () => closeModal('jira-modal'));
    }
    if (confirmJira) {
        confirmJira.addEventListener('click', confirmSendToJira);
    }
}

// ===== TASK MANAGEMENT =====

// Render tasks table
function renderTasksTable() {
    const scenarioId = scenarios[currentScenarioIndex]?.id;
    const tbody = document.getElementById('tasks-table-body');
    const emptyState = document.getElementById('tasks-empty');
    
    if (!tbody || !scenarioId) return;
    
    const taskList = tasks[scenarioId] || [];
    
    tbody.innerHTML = '';
    
    if (taskList.length === 0) {
        emptyState.classList.remove('hidden');
        return;
    }
    
    emptyState.classList.add('hidden');
    
    taskList.forEach(task => {
        // High-level task row
        const row = document.createElement('tr');
        row.className = 'bg-white hover:bg-gray-50';
        
        const hasSubtasks = task.subtasks && task.subtasks.length > 0;
        const isExpanded = expandedTasks.has(task.id);
        
        row.innerHTML = `
            <td class="px-4 py-3">
                <div class="flex items-center gap-2">
                    ${hasSubtasks ? `
                        <button onclick="toggleTaskExpand(${task.id})" class="text-gray-500 hover:text-gray-700">
                            <i class="fas fa-chevron-${isExpanded ? 'down' : 'right'}"></i>
                        </button>
                    ` : '<span class="w-4"></span>'}
                    <div class="flex-1">
                        <div class="text-sm font-medium text-gray-900">${task.title}</div>
                        ${hasSubtasks ? `<div class="text-xs text-gray-500 mt-0.5">${task.subtasks.length} subtask${task.subtasks.length > 1 ? 's' : ''}</div>` : ''}
                    </div>
                </div>
            </td>
            <td class="px-4 py-3">
                <div class="flex gap-5">
                    <button onclick="editTask(${task.id}, false)" class="text-blue-600 hover:text-blue-800" title="Edit">
                        <i class="fas fa-edit"></i>
                    </button>
                    <button onclick="deleteTask(${task.id})" class="text-blue-600 hover:text-blue-800" title="Delete">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            </td>
        `;
        
        tbody.appendChild(row);
        
        // Subtasks rows (if expanded)
        if (hasSubtasks && isExpanded) {
            task.subtasks.forEach((subtask, index) => {
                const subtaskRow = document.createElement('tr');
                subtaskRow.className = 'bg-gray-50 hover:bg-gray-100';
                
                subtaskRow.innerHTML = `
                    <td class="px-4 py-2 pl-12">
                        <div class="flex items-center gap-2">
                            <i class="fas fa-arrow-turn-up fa-rotate-90 text-gray-400 text-xs"></i>
                            <div class="text-sm text-gray-700">${subtask}</div>
                        </div>
                    </td>
                    <td class="px-4 py-2">
                        <div class="flex gap-3">
                            <button onclick="editSubtask(${task.id}, ${index})" class="text-blue-600 hover:text-blue-800 text-sm" title="Edit subtask">
                                <i class="fas fa-edit"></i>
                            </button>
                            <button onclick="deleteSubtask(${task.id}, ${index})" class="text-blue-600 hover:text-blue-800 text-sm" title="Delete subtask">
                                <i class="fas fa-trash"></i>
                            </button>
                        </div>
                    </td>
                `;
                
                tbody.appendChild(subtaskRow);
            });
        }
    });
}

// Render tasks table for Work Bench (read-only, no action buttons)
function renderWorkBenchTasksTable() {
    const scenarioId = scenarios[currentScenarioIndex]?.id;
    const tbody = document.getElementById('workbench-tasks-table-body');
    const emptyState = document.getElementById('workbench-tasks-empty');
    
    if (!tbody || !scenarioId) return;
    
    const taskList = tasks[scenarioId] || [];
    
    tbody.innerHTML = '';
    
    if (taskList.length === 0) {
        emptyState.classList.remove('hidden');
        return;
    }
    
    emptyState.classList.add('hidden');
    
    taskList.forEach(task => {
        // High-level task row
        const row = document.createElement('tr');
        row.className = 'bg-white hover:bg-gray-50';
        
        const hasSubtasks = task.subtasks && task.subtasks.length > 0;
        const isExpanded = expandedTasks.has(task.id);
        
        row.innerHTML = `
            <td class="px-4 py-3">
                <div class="flex items-center gap-2">
                    ${hasSubtasks ? `
                        <button onclick="toggleTaskExpand(${task.id})" class="text-gray-500 hover:text-gray-700">
                            <i class="fas fa-chevron-${isExpanded ? 'down' : 'right'}"></i>
                        </button>
                    ` : '<span class="w-4"></span>'}
                    <div class="flex-1">
                        <div class="text-sm font-medium text-gray-900">${task.title}</div>
                        ${hasSubtasks ? `<div class="text-xs text-gray-500 mt-0.5">${task.subtasks.length} subtask${task.subtasks.length > 1 ? 's' : ''}</div>` : ''}
                    </div>
                </div>
            </td>
        `;
        
        tbody.appendChild(row);
        
        // Subtasks rows (if expanded)
        if (hasSubtasks && isExpanded) {
            task.subtasks.forEach((subtask, index) => {
                const subtaskRow = document.createElement('tr');
                subtaskRow.className = 'bg-gray-50 hover:bg-blue-50 transition-colors';
                
                // Check if this subtask has been sent to JIRA
                const jiraKey = `${scenarioId}-${task.id}-${index}`;
                const alreadySent = sentToJira.has(jiraKey);
                
                // Calculate AI suggestions for this subtask
                const suggestedPriority = suggestPriorityForTask(task.title, subtask);
                const riceScore = calculateRICEScore(task.title, subtask);
                
                // Priority emoji
                const priorityEmoji = {
                    'Highest': '🔴',
                    'High': '🟠',
                    'Medium': '🟡',
                    'Low': '🟢',
                    'Lowest': '⚪'
                };
                
                subtaskRow.innerHTML = `
                    <td class="px-4 py-2 pl-12">
                        <div class="flex items-center justify-between gap-2">
                            <div class="flex items-center gap-2 flex-1 cursor-pointer" onclick="generateEventSpec('${task.title.replace(/'/g, "\\'")}', '${subtask.replace(/'/g, "\\'")}')">
                                <i class="fas fa-arrow-turn-up fa-rotate-90 text-gray-400 text-xs"></i>
                                <div class="flex-1">
                                    <div class="text-sm text-gray-700">${subtask}</div>
                                    <div class="flex items-center gap-3 mt-1">
                                        <span class="text-xs text-gray-500" title="AI Suggested Priority">
                                            ${priorityEmoji[suggestedPriority] || '🟡'} ${suggestedPriority}
                                        </span>
                                        <span class="text-xs text-blue-600 font-medium" title="RICE Score (Reach × Impact × Confidence / Effort)">
                                            📊 RICE: ${riceScore}
                                        </span>
                                    </div>
                                </div>
                            </div>
                            ${alreadySent ? `
                                <div class="px-2 py-1 text-xs bg-green-100 text-green-700 rounded border border-green-300 flex items-center gap-1" title="Already sent to JIRA">
                                    <i class="fas fa-check text-sm"></i>
                                    <span>Sent</span>
                                </div>
                            ` : `
                                <button onclick="event.stopPropagation(); sendToJira(${task.id}, ${index}, '${task.title.replace(/'/g, "\\'")}', '${subtask.replace(/'/g, "\\'")}')" 
                                        class="px-2 py-1 text-xs bg-blue-100 hover:bg-blue-200 text-blue-700 rounded border border-blue-300 transition-colors flex items-center gap-1"
                                        title="Send to JIRA">
                                    <i class="fab fa-jira text-sm"></i>
                                    <span>JIRA</span>
                                </button>
                            `}
                        </div>
                    </td>
                `;
                
                tbody.appendChild(subtaskRow);
            });
        }
    });
}

// Generate EventSpec for a subtask
window.generateEventSpec = function(taskTitle, subtaskDescription) {
    const eventSpecContent = document.getElementById('eventspec-content');
    
    // Show generating message
    eventSpecContent.innerHTML = `
        <div class="text-center py-12">
            <div class="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mb-4"></div>
            <p class="text-lg font-medium text-gray-700">Generating EventSpec...</p>
            <p class="text-sm text-gray-500 mt-2">Task: ${taskTitle}</p>
            <p class="text-sm text-gray-500">Subtask: ${subtaskDescription}</p>
        </div>
    `;
    
    // Generate feature slug from subtask description
    const featureSlug = subtaskDescription
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, '')
        .trim()
        .replace(/\s+/g, '_')
        .substring(0, 50);
    
    // Create default EventSpec template
    const eventSpec = {
        featureSlug: featureSlug,
        events: [
            {
                name: `${featureSlug}_initiated`,
                required: true,
                properties: ['customer_id_hash', 'device_id', 'entry_point']
            },
            {
                name: `${featureSlug}_confirmed`,
                required: true,
                properties: ['customer_id_hash', 'device_id', 'consent_checked']
            },
            {
                name: `${featureSlug}_succeeded`,
                required: true,
                properties: ['customer_id_hash', 'device_id', 'elapsed_ms']
            },
            {
                name: `${featureSlug}_error`,
                required: true,
                properties: ['customer_id_hash', 'device_id', 'error_code']
            }
        ]
    };
    
    // Simulate async operation
    setTimeout(() => {
        eventSpecContent.innerHTML = `
            <div class="space-y-4">
                <!-- Context Header -->
                <div class="bg-blue-50 border border-blue-200 rounded-lg p-4">
                    <h3 class="font-semibold text-blue-900 mb-2">📋 Feature Context</h3>
                    <p class="text-sm text-blue-700"><strong>Task:</strong> ${taskTitle}</p>
                    <p class="text-sm text-blue-700"><strong>Subtask:</strong> ${subtaskDescription}</p>
                    <p class="text-sm text-blue-700 mt-2"><strong>Feature Slug:</strong> <code class="bg-blue-100 px-2 py-0.5 rounded">${featureSlug}</code></p>
                </div>

                <!-- EventSpec Details -->
                <div class="bg-white border border-gray-200 rounded-lg p-4">
                    <div class="flex items-center justify-between mb-3">
                        <h3 class="font-semibold text-gray-900">📊 EventSpec Template</h3>
                        <div class="flex gap-2">
                            <button onclick="openPreFlightModal()" class="text-xs px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded border border-blue-700 transition-colors">
                                <i class="fas fa-vial mr-1"></i>Pre-Flight Test
                            </button>
                            <button onclick="copyEventSpec()" class="text-xs px-3 py-1 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded border border-gray-300 transition-colors">
                                <i class="fas fa-copy mr-1"></i>Copy JSON
                            </button>
                        </div>
                    </div>
                    <pre id="eventspec-json" class="text-xs text-gray-800 whitespace-pre font-mono bg-gray-50 p-3 rounded border border-gray-200 overflow-x-auto">${JSON.stringify(eventSpec, null, 2)}</pre>
                </div>

                <!-- Required Events Table -->
                <div class="bg-white border border-gray-200 rounded-lg overflow-hidden">
                    <div class="bg-gray-50 px-4 py-3 border-b border-gray-200">
                        <h3 class="font-semibold text-gray-900">🎯 Required Events</h3>
                        <p class="text-xs text-gray-600 mt-1">These events enable clean funnel analysis and compliance evidence</p>
                    </div>
                    <div class="overflow-x-auto">
                        <table class="min-w-full divide-y divide-gray-200">
                            <thead class="bg-gray-50">
                                <tr>
                                    <th class="px-4 py-2 text-left text-xs font-semibold text-gray-700 uppercase">Event Name</th>
                                    <th class="px-4 py-2 text-left text-xs font-semibold text-gray-700 uppercase">Required Properties</th>
                                    <th class="px-4 py-2 text-left text-xs font-semibold text-gray-700 uppercase">Purpose</th>
                                </tr>
                            </thead>
                            <tbody class="bg-white divide-y divide-gray-100">
                                ${eventSpec.events.map(event => {
                                    const purpose = event.name.includes('_initiated') ? 'User starts the feature flow' :
                                                   event.name.includes('_confirmed') ? 'User confirms action with consent' :
                                                   event.name.includes('_succeeded') ? 'Feature completes successfully' :
                                                   event.name.includes('_error') ? 'Feature encounters an error' : 'Custom event';
                                    return `
                                        <tr class="hover:bg-gray-50">
                                            <td class="px-4 py-3">
                                                <code class="text-xs bg-blue-50 text-blue-700 px-2 py-1 rounded">${event.name}</code>
                                            </td>
                                            <td class="px-4 py-3">
                                                <div class="flex flex-wrap gap-1">
                                                    ${event.properties.map(prop => 
                                                        `<span class="text-xs bg-gray-100 text-gray-700 px-2 py-0.5 rounded border border-gray-200">${prop}</span>`
                                                    ).join('')}
                                                </div>
                                            </td>
                                            <td class="px-4 py-3 text-xs text-gray-600">${purpose}</td>
                                        </tr>
                                    `;
                                }).join('')}
                            </tbody>
                        </table>
                    </div>
                </div>

                <!-- Implementation Guide -->
                <div class="bg-amber-50 border border-amber-200 rounded-lg p-4">
                    <h3 class="font-semibold text-amber-900 mb-2">⚠️ Pre-Flight Requirements</h3>
                    <ul class="text-sm text-amber-800 space-y-1 list-disc list-inside">
                        <li>All events must be emitted in the codebase</li>
                        <li>All required properties must be present for each event</li>
                        <li>Common emission patterns: <code class="bg-amber-100 px-1 rounded text-xs">emit()</code>, <code class="bg-amber-100 px-1 rounded text-xs">analytics.track()</code>, <code class="bg-amber-100 px-1 rounded text-xs">logEvent()</code></li>
                        <li><strong>No tracking = No ship</strong> - Pre-flight must pass before deployment</li>
                    </ul>
                </div>

                <!-- Example Implementation -->
                <div class="bg-white border border-gray-200 rounded-lg p-4">
                    <h3 class="font-semibold text-gray-900 mb-2">💻 Example Implementation</h3>
                    <pre class="text-xs text-gray-800 whitespace-pre font-mono bg-gray-50 p-3 rounded border border-gray-200 overflow-x-auto">// Example: JavaScript/TypeScript
analytics.track('${featureSlug}_initiated', {
  customer_id_hash: user.idHash,
  device_id: device.id,
  entry_point: 'dashboard_button'
});

// After user confirmation
analytics.track('${featureSlug}_confirmed', {
  customer_id_hash: user.idHash,
  device_id: device.id,
  consent_checked: true
});

// On success
analytics.track('${featureSlug}_succeeded', {
  customer_id_hash: user.idHash,
  device_id: device.id,
  elapsed_ms: performance.now() - startTime
});

// On error
analytics.track('${featureSlug}_error', {
  customer_id_hash: user.idHash,
  device_id: device.id,
  error_code: error.code
});</pre>
                </div>
            </div>
        `;
        
        // Store the EventSpec for later use
        window.currentEventSpec = eventSpec;
    }, 800);
};

// Copy EventSpec JSON to clipboard
window.copyEventSpec = function() {
    if (!window.currentEventSpec) return;
    
    const json = JSON.stringify(window.currentEventSpec, null, 2);
    navigator.clipboard.writeText(json).then(() => {
        // Visual feedback
        const btn = event.target.closest('button');
        const originalHTML = btn.innerHTML;
        btn.innerHTML = '<i class="fas fa-check mr-1"></i>Copied!';
        btn.classList.add('bg-green-100', 'text-green-700');
        
        setTimeout(() => {
            btn.innerHTML = originalHTML;
            btn.classList.remove('bg-green-100', 'text-green-700');
        }, 2000);
    }).catch(err => {
        console.error('Failed to copy:', err);
    });
};

// Generate verbose JIRA description preview (markdown format)
function generateVerboseJiraDescription(subtaskDescription) {
    const featureSlug = subtaskDescription
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, '')
        .replace(/\s+/g, '_')
        .substring(0, 50);
    
    return `## Description

As a developer, I need to implement telemetry tracking for: ${subtaskDescription}

This will enable product analytics and ensure compliance with our "no tracking = no ship" policy.

---

## Acceptance Criteria

1. **Event Triggering**
   - Given the feature is accessed
   - When the user performs the action
   - Then the \`${featureSlug}_initiated\` event should be sent

2. **Property Inclusion**
   - Given an event is triggered
   - When telemetry is sent
   - Then all required properties (customer_id_hash, device_id, timestamp) must be included

3. **Error Handling**
   - Given a telemetry failure occurs
   - When the error is caught
   - Then the \`${featureSlug}_error\` event should be sent with error details

4. **Retry Behavior**
   - Given telemetry send fails
   - When network is unavailable
   - Then events should be queued and retried with exponential backoff

5. **Data Validation**
   - Given an event is about to be sent
   - When property values are validated
   - Then invalid or missing required properties should prevent sending

---

## Telemetry Events

\`\`\`yaml
events:
  - name: ${featureSlug}_initiated
    description: "User initiated the feature"
    required_properties:
      - customer_id_hash
      - device_id
      - timestamp
      - feature_name
    
  - name: ${featureSlug}_confirmed
    description: "User confirmed the action"
    required_properties:
      - customer_id_hash
      - device_id
      - timestamp
    
  - name: ${featureSlug}_succeeded
    description: "Feature completed successfully"
    required_properties:
      - customer_id_hash
      - device_id
      - timestamp
      - duration_ms
    
  - name: ${featureSlug}_error
    description: "Feature encountered an error"
    required_properties:
      - customer_id_hash
      - device_id
      - timestamp
      - error_code
      - error_message
\`\`\`

---

## Prioritization Metrics

- **RICE Score**: 180
- **WSJF**: 1.8
- **Effort**: 5 story points
- **OKR**: improve-retention

---

## Links

- [PM Console Dashboard](http://localhost:3000/dashboard/story/${featureSlug})
`;
}

// AI-powered team suggestion based on task description
function suggestTeamForTask(taskTitle, subtaskDescription) {
    const combined = `${taskTitle} ${subtaskDescription}`.toLowerCase();
    
    // Team keywords with weighted scoring
    const teamPatterns = {
        frontend: {
            keywords: ['ui', 'ux', 'interface', 'button', 'form', 'page', 'component', 'css', 'styling', 'layout', 'responsive', 'design system', 'animation', 'modal', 'dropdown', 'navigation', 'react', 'vue', 'angular', 'html', 'javascript', 'typescript', 'frontend', 'client-side', 'browser', 'dom'],
            icon: '🎨',
            weight: 1.0
        },
        backend: {
            keywords: ['api', 'endpoint', 'server', 'database', 'query', 'sql', 'authentication', 'authorization', 'microservice', 'service', 'rest', 'graphql', 'backend', 'server-side', 'node', 'python', 'java', 'express', 'flask', 'django', 'spring', 'cache', 'redis', 'mongodb', 'postgres', 'mysql'],
            icon: '⚙️',
            weight: 1.0
        },
        data: {
            keywords: ['analytics', 'telemetry', 'tracking', 'event', 'metric', 'dashboard', 'report', 'visualization', 'chart', 'graph', 'data pipeline', 'etl', 'bigquery', 'snowflake', 'data warehouse', 'kafka', 'streaming', 'batch processing', 'machine learning', 'ml', 'ai model'],
            icon: '📊',
            weight: 1.2  // Higher weight for telemetry-related tasks
        },
        mobile: {
            keywords: ['ios', 'android', 'mobile', 'app', 'swift', 'kotlin', 'react native', 'flutter', 'push notification', 'deep link', 'mobile ui', 'gesture', 'touch', 'camera', 'location', 'offline', 'native'],
            icon: '📱',
            weight: 1.0
        },
        devops: {
            keywords: ['deploy', 'deployment', 'infrastructure', 'kubernetes', 'docker', 'ci/cd', 'pipeline', 'aws', 'azure', 'gcp', 'cloud', 'terraform', 'ansible', 'monitoring', 'logging', 'prometheus', 'grafana', 'jenkins', 'github actions', 'scaling', 'load balancer'],
            icon: '🚀',
            weight: 1.0
        },
        qa: {
            keywords: ['test', 'testing', 'quality', 'qa', 'automation', 'selenium', 'cypress', 'jest', 'unit test', 'integration test', 'e2e', 'bug', 'regression', 'validation', 'verification'],
            icon: '✅',
            weight: 1.0
        },
        design: {
            keywords: ['design', 'wireframe', 'mockup', 'prototype', 'figma', 'sketch', 'user flow', 'user journey', 'persona', 'branding', 'visual design', 'interaction design', 'accessibility', 'usability'],
            icon: '🎭',
            weight: 1.0
        }
    };
    
    // Calculate scores for each team
    const scores = {};
    let maxScore = 0;
    let suggestedTeam = 'data'; // Default to data team since we're dealing with telemetry
    
    for (const [team, config] of Object.entries(teamPatterns)) {
        let score = 0;
        
        // Count keyword matches
        for (const keyword of config.keywords) {
            if (combined.includes(keyword)) {
                score += config.weight;
            }
        }
        
        scores[team] = score;
        
        if (score > maxScore) {
            maxScore = score;
            suggestedTeam = team;
        }
    }
    
    // If no keywords matched, default to data team for telemetry tasks
    if (maxScore === 0) {
        suggestedTeam = 'data';
    }
    
    console.log('Team suggestion scores:', scores, 'Selected:', suggestedTeam);
    
    return {
        team: suggestedTeam,
        icon: teamPatterns[suggestedTeam].icon,
        confidence: maxScore > 0 ? 'high' : 'default',
        scores: scores
    };
}

// AI-powered priority suggestion based on task description
function suggestPriorityForTask(taskTitle, subtaskDescription) {
    const combined = `${taskTitle} ${subtaskDescription}`.toLowerCase();
    
    // Priority keywords with weighted scoring
    const priorityPatterns = {
        highest: {
            keywords: ['critical', 'blocker', 'urgent', 'security', 'vulnerability', 'crash', 'data loss', 'breach', 'outage', 'production down', 'emergency', 'hotfix', 'severe'],
            weight: 5
        },
        high: {
            keywords: ['important', 'high priority', 'compliance', 'gdpr', 'privacy', 'legal', 'regulation', 'performance', 'bug', 'error', 'broken', 'not working', 'failing'],
            weight: 4
        },
        medium: {
            keywords: ['telemetry', 'tracking', 'analytics', 'event', 'metric', 'improvement', 'enhancement', 'feature', 'optimize', 'refactor'],
            weight: 3
        },
        low: {
            keywords: ['nice to have', 'polish', 'minor', 'cosmetic', 'cleanup', 'documentation', 'comment', 'typo'],
            weight: 2
        },
        lowest: {
            keywords: ['trivial', 'future', 'someday', 'consider', 'maybe', 'optional'],
            weight: 1
        }
    };
    
    let maxScore = 0;
    let suggestedPriority = 'Medium'; // Default to Medium
    
    // Calculate scores
    for (const [priority, config] of Object.entries(priorityPatterns)) {
        let score = 0;
        for (const keyword of config.keywords) {
            if (combined.includes(keyword)) {
                score += config.weight;
            }
        }
        
        if (score > maxScore) {
            maxScore = score;
            suggestedPriority = priority.charAt(0).toUpperCase() + priority.slice(1);
        }
    }
    
    // Default to Medium for telemetry tasks if no specific priority keywords found
    if (maxScore === 0 && (combined.includes('telemetry') || combined.includes('tracking') || combined.includes('analytics'))) {
        suggestedPriority = 'Medium';
    }
    
    console.log('Priority suggestion:', suggestedPriority, 'Score:', maxScore);
    
    return suggestedPriority;
}

// Calculate RICE score for a task
function calculateRICEScore(taskTitle, subtaskDescription) {
    // Simplified RICE calculation
    // Reach: Default 100 users affected
    const reach = 100;
    
    // Impact: Based on task importance (1-3)
    let impact = 2; // Default medium impact
    const combined = `${taskTitle} ${subtaskDescription}`.toLowerCase();
    if (combined.includes('critical') || combined.includes('security') || combined.includes('compliance')) {
        impact = 3; // High impact
    } else if (combined.includes('minor') || combined.includes('polish') || combined.includes('cosmetic')) {
        impact = 1; // Low impact
    }
    
    // Confidence: Default 80% for telemetry tasks
    const confidence = 0.8;
    
    // Effort: Default 5 story points (person-months)
    const effort = 1; // 1 person-month
    
    // RICE = (Reach × Impact × Confidence) / Effort
    const rice = Math.round((reach * impact * confidence) / effort);
    
    return rice;
}

// Send subtask to JIRA
window.sendToJira = function(taskId, subtaskIndex, taskTitle, subtaskDescription) {
    const scenarioId = scenarios[currentScenarioIndex]?.id;
    const jiraKey = `${scenarioId}-${taskId}-${subtaskIndex}`;
    
    // Check if already sent
    if (sentToJira.has(jiraKey)) {
        alert('⚠️ This subtask has already been sent to JIRA.');
        return;
    }
    
    console.log('Send to JIRA:', taskId, subtaskIndex, taskTitle, subtaskDescription);
    
    // Store the current JIRA context
    window.currentJiraContext = {
        taskId,
        subtaskIndex,
        taskTitle,
        subtaskDescription,
        jiraKey
    };
    
    // Update modal content
    document.getElementById('jira-subtask-description').textContent = subtaskDescription;
    
    // Generate and populate verbose description
    const verboseDescription = generateVerboseJiraDescription(subtaskDescription);
    document.getElementById('jira-description-preview').value = verboseDescription;
    
    // AI team suggestion
    const teamSuggestion = suggestTeamForTask(taskTitle, subtaskDescription);
    const teamSelect = document.getElementById('jira-team-select');
    const aiTeamBadge = document.getElementById('ai-team-badge');
    
    // Set the suggested team
    teamSelect.value = teamSuggestion.team;
    
    // Always show AI suggestion badge
    aiTeamBadge.classList.remove('hidden');
    
    // AI priority suggestion
    const suggestedPriority = suggestPriorityForTask(taskTitle, subtaskDescription);
    const prioritySelect = document.getElementById('jira-priority-select');
    prioritySelect.value = suggestedPriority;
    
    // Show modal
    showModal('jira-modal');
};

// Confirm send to JIRA
async function confirmSendToJira() {
    if (!window.currentJiraContext) return;
    
    const { taskId, subtaskIndex, taskTitle, subtaskDescription, jiraKey } = window.currentJiraContext;
    
    // Get the edited description from the textarea
    const editedDescription = document.getElementById('jira-description-preview').value;
    
    // Get the selected team
    const selectedTeam = document.getElementById('jira-team-select').value;
    const teamOption = document.querySelector(`#jira-team-select option[value="${selectedTeam}"]`);
    const teamLabel = teamOption ? teamOption.textContent : selectedTeam;
    
    // Get the selected priority
    const selectedPriority = document.getElementById('jira-priority-select').value;
    
    console.log('Confirming send to JIRA:', taskTitle, subtaskDescription, 'Team:', selectedTeam, 'Priority:', selectedPriority);
    
    // Close modal
    closeModal('jira-modal');
    
    // Show loading state
    const loadingAlert = document.createElement('div');
    loadingAlert.id = 'jira-loading';
    loadingAlert.className = 'fixed top-4 right-4 bg-blue-100 border border-blue-300 text-blue-800 px-6 py-4 rounded-lg shadow-lg z-50 flex items-center gap-3';
    loadingAlert.innerHTML = `
        <div class="inline-block animate-spin rounded-full h-5 w-5 border-b-2 border-blue-600"></div>
        <span>Creating JIRA issue for ${selectedTeam} team...</span>
    `;
    document.body.appendChild(loadingAlert);
    
    try {
        // Call the JIRA API with edited description
        const response = await fetch('http://localhost:6001/api/jira/create-issue', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                taskTitle: taskTitle,
                subtaskDescription: subtaskDescription,
                customDescription: editedDescription,  // Send the edited description
                assignedTeam: selectedTeam,  // Send the selected team
                teamLabel: teamLabel,  // Send the full team label
                priority: selectedPriority  // Send the selected priority
            })
        });
        
        const result = await response.json();
        
        // Remove loading indicator
        document.body.removeChild(loadingAlert);
        
        if (result.success) {
            // Mark as sent to JIRA
            sentToJira.add(jiraKey);
            
            // Re-render the Work Bench tasks to show the updated status
            renderWorkBenchTasksTable();
            
            // Show success message with JIRA link
            const successDiv = document.createElement('div');
            successDiv.className = 'fixed top-4 right-4 bg-green-100 border border-green-300 text-green-800 px-6 py-4 rounded-lg shadow-lg z-50';
            successDiv.innerHTML = `
                <div class="flex items-start gap-3">
                    <i class="fas fa-check-circle text-2xl text-green-600"></i>
                    <div>
                        <p class="font-semibold mb-1">✅ JIRA Issue Created!</p>
                        <p class="text-sm mb-2"><strong>${result.issueKey}</strong></p>
                        <a href="${result.issueUrl}" target="_blank" class="text-sm text-blue-600 hover:text-blue-800 underline">
                            Open in JIRA <i class="fas fa-external-link-alt text-xs"></i>
                        </a>
                    </div>
                </div>
            `;
            document.body.appendChild(successDiv);
            
            // Auto-remove after 8 seconds
            setTimeout(() => {
                if (successDiv.parentNode) {
                    document.body.removeChild(successDiv);
                }
            }, 8000);
        } else {
            // Show error message
            alert(`❌ Failed to create JIRA issue:\n\n${result.error}`);
        }
    } catch (error) {
        // Remove loading indicator
        if (document.getElementById('jira-loading')) {
            document.body.removeChild(document.getElementById('jira-loading'));
        }
        
        console.error('Error creating JIRA issue:', error);
        alert(`❌ Error creating JIRA issue:\n\n${error.message}`);
    }
    
    // Clear context
    window.currentJiraContext = null;
}

// Open Pre-Flight Test Modal
window.openPreFlightModal = function() {
    if (!window.currentEventSpec) {
        alert('Please generate an EventSpec first by clicking on a subtask.');
        return;
    }
    
    // Clear previous results
    document.getElementById('preflight-code-input').value = '';
    document.getElementById('preflight-results').classList.add('hidden');
    
    showModal('preflight-modal');
};

// Load Pre-Flight Sample Code
window.loadPreFlightSample = function(type) {
    if (!window.currentEventSpec) return;
    
    const featureSlug = window.currentEventSpec.featureSlug;
    const codeInput = document.getElementById('preflight-code-input');
    
    if (type === 'passing') {
        // Sample code with ALL required events and properties
        codeInput.value = `// Passing sample - All events and properties present

function handleFeature() {
  const startTime = performance.now();
  
  // Event 1: User initiates the feature
  analytics.track('${featureSlug}_initiated', {
    customer_id_hash: user.getIdHash(),
    device_id: device.getId(),
    entry_point: 'dashboard_button'
  });
  
  // Show confirmation dialog
  const confirmed = await showConfirmationDialog();
  
  if (confirmed) {
    // Event 2: User confirms with consent
    analytics.track('${featureSlug}_confirmed', {
      customer_id_hash: user.getIdHash(),
      device_id: device.getId(),
      consent_checked: true
    });
    
    try {
      // Execute feature logic
      const result = await executeFeature();
      
      // Event 3: Feature succeeded
      analytics.track('${featureSlug}_succeeded', {
        customer_id_hash: user.getIdHash(),
        device_id: device.getId(),
        elapsed_ms: performance.now() - startTime
      });
      
      return result;
    } catch (error) {
      // Event 4: Error occurred
      analytics.track('${featureSlug}_error', {
        customer_id_hash: user.getIdHash(),
        device_id: device.getId(),
        error_code: error.code
      });
      
      throw error;
    }
  }
}`;
    } else {
        // Sample code MISSING consent_checked property in confirmed event
        codeInput.value = `// Failing sample - Missing 'consent_checked' property

function handleFeature() {
  const startTime = performance.now();
  
  // Event 1: User initiates the feature
  analytics.track('${featureSlug}_initiated', {
    customer_id_hash: user.getIdHash(),
    device_id: device.getId(),
    entry_point: 'dashboard_button'
  });
  
  // Show confirmation dialog
  const confirmed = await showConfirmationDialog();
  
  if (confirmed) {
    // Event 2: User confirms - MISSING consent_checked property!
    analytics.track('${featureSlug}_confirmed', {
      customer_id_hash: user.getIdHash(),
      device_id: device.getId()
      // ❌ Missing: consent_checked property
    });
    
    try {
      // Execute feature logic
      const result = await executeFeature();
      
      // Event 3: Feature succeeded
      analytics.track('${featureSlug}_succeeded', {
        customer_id_hash: user.getIdHash(),
        device_id: device.getId(),
        elapsed_ms: performance.now() - startTime
      });
      
      return result;
    } catch (error) {
      // Event 4: Error occurred
      analytics.track('${featureSlug}_error', {
        customer_id_hash: user.getIdHash(),
        device_id: device.getId(),
        error_code: error.code
      });
      
      throw error;
    }
  }
}`;
    }
    
    // Clear previous results
    document.getElementById('preflight-results').classList.add('hidden');
};

// Run Pre-Flight Test
window.runPreFlightTest = function() {
    const codeInput = document.getElementById('preflight-code-input');
    const resultsDiv = document.getElementById('preflight-results');
    const code = codeInput.value.trim();
    
    console.log('runPreFlightTest called, code length:', code.length);
    
    if (!code) {
        alert('Please paste some code to test or load a sample.');
        return;
    }
    
    if (!window.currentEventSpec) {
        alert('No EventSpec available. Please generate one first.');
        return;
    }
    
    console.log('Running pre-flight test with EventSpec:', window.currentEventSpec);
    
    // Show loading state
    resultsDiv.innerHTML = `
        <div class="text-center py-8">
            <div class="inline-block animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600 mb-3"></div>
            <p class="text-sm text-gray-600">Scanning code...</p>
        </div>
    `;
    resultsDiv.classList.remove('hidden');
    
    // Simulate scanning delay
    setTimeout(() => {
        const result = window.scanCodeForEvents(code, window.currentEventSpec);
        console.log('Scan results:', result);
        window.displayPreFlightResults(result);
    }, 1000);
};

// Scan code for required events and properties
window.scanCodeForEvents = function(code, eventSpec) {
    const missing = [];
    const matches = [];
    
    // Common event emission patterns
    const emissionPatterns = [
        /analytics\.track\s*\(\s*['"]([^'"]+)['"]\s*,\s*\{([^}]+)\}/g,
        /emit\s*\(\s*['"]([^'"]+)['"]\s*,\s*\{([^}]+)\}/g,
        /logEvent\s*\(\s*['"]([^'"]+)['"]\s*,\s*\{([^}]+)\}/g,
        /mixpanel\.track\s*\(\s*['"]([^'"]+)['"]\s*,\s*\{([^}]+)\}/g,
        /firebase\.logEvent\s*\(\s*['"]([^'"]+)['"]\s*,\s*\{([^}]+)\}/g
    ];
    
    eventSpec.events.forEach(requiredEvent => {
        let eventFound = false;
        let foundProperties = [];
        let matchLine = 0;
        
        // Search for this event in the code
        for (const pattern of emissionPatterns) {
            pattern.lastIndex = 0; // Reset regex
            let match;
            
            while ((match = pattern.exec(code)) !== null) {
                const eventName = match[1];
                const propertiesBlock = match[2];
                
                if (eventName === requiredEvent.name) {
                    eventFound = true;
                    
                    // Calculate line number
                    const upToMatch = code.substring(0, match.index);
                    matchLine = upToMatch.split('\n').length;
                    
                    // Check which properties are present
                    requiredEvent.properties.forEach(prop => {
                        if (propertiesBlock.includes(prop)) {
                            foundProperties.push(prop);
                        }
                    });
                    
                    break;
                }
            }
            
            if (eventFound) break;
        }
        
        // Determine missing properties
        const missingProperties = requiredEvent.properties.filter(
            prop => !foundProperties.includes(prop)
        );
        
        if (!eventFound) {
            missing.push({
                event: requiredEvent.name,
                missingProperties: requiredEvent.properties,
                reason: 'Event not found in code'
            });
        } else if (missingProperties.length > 0) {
            missing.push({
                event: requiredEvent.name,
                missingProperties: missingProperties,
                reason: 'Missing required properties'
            });
        } else {
            matches.push({
                event: requiredEvent.name,
                line: matchLine,
                foundProperties: foundProperties
            });
        }
    });
    
    const status = missing.length === 0 ? 'PASS' : 'FAIL';
    
    return {
        status,
        missing,
        matches,
        scanned: {
            bytes: code.length,
            durationMs: 150
        }
    };
};

// Display Pre-Flight Test Results
window.displayPreFlightResults = function(result) {
    const resultsContent = document.getElementById('preflight-results-content');
    
    console.log('Displaying results:', result);
    
    const isPassing = result.status === 'PASS';
    
    let html = '';
    
    // Status Banner - using explicit classes instead of template variables
    if (isPassing) {
        html = `
            <!-- Status Banner -->
            <div class="bg-green-50 border-2 border-green-200 rounded-lg p-4 mb-4">
                <div class="flex items-center gap-3">
                    <i class="fas fa-check-circle text-3xl text-green-600"></i>
                    <div class="flex-1">
                        <h3 class="font-bold text-green-900 text-lg">${result.status}</h3>
                        <p class="text-sm text-green-700">
                            All required events and properties found! ✨
                        </p>
                        <p class="text-xs text-green-600 mt-1">
                            Scanned ${result.scanned.bytes} bytes in ${result.scanned.durationMs}ms
                        </p>
                    </div>
                </div>
            </div>
        `;
    } else {
        html = `
            <!-- Status Banner -->
            <div class="bg-red-50 border-2 border-red-200 rounded-lg p-4 mb-4">
                <div class="flex items-center gap-3">
                    <i class="fas fa-times-circle text-3xl text-red-600"></i>
                    <div class="flex-1">
                        <h3 class="font-bold text-red-900 text-lg">${result.status}</h3>
                        <p class="text-sm text-red-700">
                            Some events or properties are missing. Fix them before shipping.
                        </p>
                        <p class="text-xs text-red-600 mt-1">
                            Scanned ${result.scanned.bytes} bytes in ${result.scanned.durationMs}ms
                        </p>
                    </div>
                </div>
            </div>
        `;
    }
    
    // Missing events/properties table
    if (result.missing.length > 0) {
        html += `
            <div class="bg-red-50 border border-red-200 rounded-lg p-4 mb-4">
                <h3 class="font-semibold text-red-900 mb-3 flex items-center gap-2">
                    <i class="fas fa-exclamation-triangle"></i>
                    Missing Requirements
                </h3>
                <div class="space-y-2">
                    ${result.missing.map(item => `
                        <div class="bg-white border border-red-200 rounded p-3">
                            <div class="font-medium text-red-900 text-sm mb-1">
                                <code class="bg-red-100 px-2 py-0.5 rounded">${item.event}</code>
                            </div>
                            <div class="text-xs text-red-700 mb-2">${item.reason}</div>
                            <div class="flex flex-wrap gap-1">
                                ${item.missingProperties.map(prop => 
                                    `<span class="text-xs bg-red-100 text-red-700 px-2 py-0.5 rounded border border-red-300">${prop}</span>`
                                ).join('')}
                            </div>
                        </div>
                    `).join('')}
                </div>
            </div>
        `;
    }
    
    // Matches table
    if (result.matches.length > 0) {
        html += `
            <div class="bg-green-50 border border-green-200 rounded-lg p-4">
                <h3 class="font-semibold text-green-900 mb-3 flex items-center gap-2">
                    <i class="fas fa-check"></i>
                    Found Events (${result.matches.length})
                </h3>
                <div class="space-y-2">
                    ${result.matches.map(item => `
                        <div class="bg-white border border-green-200 rounded p-3">
                            <div class="flex items-center justify-between mb-2">
                                <code class="text-sm bg-green-100 text-green-800 px-2 py-0.5 rounded">${item.event}</code>
                                <span class="text-xs text-green-600">Line ${item.line}</span>
                            </div>
                            <div class="flex flex-wrap gap-1">
                                ${item.foundProperties.map(prop => 
                                    `<span class="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded border border-green-300">${prop}</span>`
                                ).join('')}
                            </div>
                        </div>
                    `).join('')}
                </div>
            </div>
        `;
    }
    
    console.log('Setting results HTML, length:', html.length);
    resultsContent.innerHTML = html;
    
    // Close the test modal and show results modal
    closeModal('preflight-modal');
    showModal('preflight-results-modal');
    
    console.log('Results modal displayed');
};

// Toggle task expand/collapse
window.toggleTaskExpand = function(taskId) {
    if (expandedTasks.has(taskId)) {
        expandedTasks.delete(taskId);
    } else {
        expandedTasks.add(taskId);
    }
    renderTasksTable();
    renderWorkBenchTasksTable(); // Update Work Bench view too
};

// Edit task (high-level or subtask)
window.editTask = function(taskId, isSubtask = false) {
    const scenarioId = scenarios[currentScenarioIndex]?.id;
    if (!scenarioId) return;
    
    const task = tasks[scenarioId].find(t => t.id === taskId);
    if (!task) return;
    
    currentEditingTaskId = taskId;
    document.getElementById('task-modal-title').textContent = 'Edit Task';
    document.getElementById('task-description').value = task.title;
    showModal('task-modal');
};

// Edit subtask
window.editSubtask = function(taskId, subtaskIndex) {
    const scenarioId = scenarios[currentScenarioIndex]?.id;
    if (!scenarioId) return;
    
    const task = tasks[scenarioId].find(t => t.id === taskId);
    if (!task || !task.subtasks || !task.subtasks[subtaskIndex]) return;
    
    const subtaskText = prompt('Edit subtask:', task.subtasks[subtaskIndex]);
    if (subtaskText !== null && subtaskText.trim()) {
        task.subtasks[subtaskIndex] = subtaskText.trim();
        renderTasksTable();
        showNotification('Subtask updated successfully', 'success');
    }
};

// Save task
function saveTask() {
    const scenarioId = scenarios[currentScenarioIndex]?.id;
    if (!scenarioId) return;
    
    const description = document.getElementById('task-description').value.trim();
    
    if (!description) {
        showNotification('Please enter a task description', 'error');
        return;
    }
    
    if (!tasks[scenarioId]) {
        tasks[scenarioId] = [];
    }
    
    if (currentEditingTaskId !== null) {
        // Edit existing task
        const task = tasks[scenarioId].find(t => t.id === currentEditingTaskId);
        if (task) {
            task.title = description;
            showNotification('Task updated successfully', 'success');
        }
    }
    
    renderTasksTable();
    closeModal('task-modal');
}

// Delete task
window.deleteTask = function(taskId) {
    const scenarioId = scenarios[currentScenarioIndex]?.id;
    if (!scenarioId) return;
    
    if (confirm('Are you sure you want to delete this task and all its subtasks?')) {
        tasks[scenarioId] = tasks[scenarioId].filter(t => t.id !== taskId);
        expandedTasks.delete(taskId);
        renderTasksTable();
        showNotification('Task deleted successfully', 'success');
    }
};

// Delete subtask
window.deleteSubtask = function(taskId, subtaskIndex) {
    const scenarioId = scenarios[currentScenarioIndex]?.id;
    if (!scenarioId) return;
    
    const task = tasks[scenarioId].find(t => t.id === taskId);
    if (!task) return;
    
    if (confirm('Are you sure you want to delete this subtask?')) {
        task.subtasks.splice(subtaskIndex, 1);
        renderTasksTable();
        showNotification('Subtask deleted successfully', 'success');
    }
};

// ===== ANALYSIS CHAT =====

// Auto-generate task suggestions on page load
async function autoGenerateTaskSuggestions() {
    const scenarioId = scenarios[currentScenarioIndex]?.id;
    if (!scenarioId) return;
    
    const vizList = visualizations[scenarioId] || [];
    if (vizList.length === 0) return;
    
    // Initialize chat messages for scenario if needed
    if (!analysisChatMessages[scenarioId]) {
        analysisChatMessages[scenarioId] = [];
    }
    
    // Show typing indicator
    const messagesContainer = document.getElementById('analysis-chat-messages');
    const typingDiv = document.createElement('div');
    typingDiv.className = 'flex items-start gap-3 typing-indicator';
    typingDiv.innerHTML = `
        <div class="w-8 h-8 rounded-full bg-purple-100 flex items-center justify-center flex-shrink-0">
            <i class="fas fa-robot text-purple-600 text-sm"></i>
        </div>
        <div class="flex-1 bg-gray-100 rounded-lg p-3">
            <div class="text-sm text-gray-600">Analyzing your visualizations...</div>
        </div>
    `;
    messagesContainer.appendChild(typingDiv);
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
    
    try {
        // Filter to only include charts (visualizations with chart_data metadata)
        const chartVizList = vizList.filter(viz => 
            viz.metadata && viz.metadata.chart_data
        );
        
        if (chartVizList.length === 0) {
            // No charts available, don't auto-generate
            messagesContainer.removeChild(typingDiv);
            return;
        }
        
        // Build detailed context with chart visualization metadata only
        let contextMessage = 'Based on the following chart visualizations, suggest high-level tasks with subtasks. For each task, explain which visualization(s) it relates to and why.\n\nChart Visualizations:\n';
        
        chartVizList.forEach((viz, index) => {
            contextMessage += `\n${index + 1}. "${viz.description}" (Type: ${viz.type})`;
            if (viz.metadata.user_query) {
                contextMessage += `\n   Original Query: ${viz.metadata.user_query}`;
            }
            if (viz.metadata.sql_query) {
                contextMessage += `\n   SQL Query: ${viz.metadata.sql_query}`;
            }
            if (viz.metadata.chart_data) {
                contextMessage += `\n   Chart Data: ${JSON.stringify(viz.metadata.chart_data)}`;
            }
        });
        
        contextMessage += '\n\nPlease provide:\n1. A conversational explanation of what you see in these chart visualizations\n2. Specific correlations between each suggested task and the relevant chart visualization(s)\n3. A JSON array of tasks at the end in this format: [{"title": "Task name", "subtasks": ["subtask 1", "subtask 2"], "source": "Visualization #X: description"}]';
        
        // Send to Analysis Assistant endpoint
        const response = await fetch('http://localhost:6001/api/analysis-chat', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ message: contextMessage })
        });
        
        const data = await response.json();
        
        // Remove typing indicator
        messagesContainer.removeChild(typingDiv);
        
        // Try to extract JSON tasks from response
        const extractedTasks = extractTasksFromResponse(data.response);
        
        // Remove JSON from the response text before displaying
        let displayResponse = data.response;
        if (extractedTasks) {
            // Find and remove the JSON array from the response
            const arrayStart = data.response.indexOf('[');
            if (arrayStart !== -1) {
                // Find the matching closing bracket
                let bracketCount = 0;
                let arrayEnd = -1;
                for (let i = arrayStart; i < data.response.length; i++) {
                    if (data.response[i] === '[') bracketCount++;
                    if (data.response[i] === ']') {
                        bracketCount--;
                        if (bracketCount === 0) {
                            arrayEnd = i + 1;
                            break;
                        }
                    }
                }
                if (arrayEnd !== -1) {
                    displayResponse = data.response.substring(0, arrayStart) + data.response.substring(arrayEnd);
                    displayResponse = displayResponse.trim();
                }
            }
        }
        
        // Add AI response (without JSON)
        analysisChatMessages[scenarioId].push({
            role: 'assistant',
            content: displayResponse,
            timestamp: new Date().toISOString(),
            hasTasks: extractedTasks !== null
        });
        
        renderAnalysisChatMessages();
        
        // If tasks were found, show approval modal
        if (extractedTasks && extractedTasks.length > 0) {
            pendingTasksFromAI = extractedTasks;
            showTaskApprovalModal(extractedTasks);
        }
        
    } catch (error) {
        console.error('Error auto-generating task suggestions:', error);
        if (messagesContainer.contains(typingDiv)) {
            messagesContainer.removeChild(typingDiv);
        }
        // Add error message to chat
        analysisChatMessages[scenarioId].push({
            role: 'assistant',
            content: 'I\'m ready to help analyze your visualizations. Just ask me to generate tasks or answer any questions!',
            timestamp: new Date().toISOString()
        });
        renderAnalysisChatMessages();
    }
}

// Send analysis chat message
async function sendAnalysisChatMessage() {
    const scenarioId = scenarios[currentScenarioIndex]?.id;
    if (!scenarioId) return;
    
    const input = document.getElementById('analysis-chat-input');
    const message = input.value.trim();
    
    if (!message) return;
    
    // Initialize chat messages for scenario if needed
    if (!analysisChatMessages[scenarioId]) {
        analysisChatMessages[scenarioId] = [];
    }
    
    // Add user message
    analysisChatMessages[scenarioId].push({
        role: 'user',
        content: message,
        timestamp: new Date().toISOString()
    });
    
    renderAnalysisChatMessages();
    input.value = '';
    
    // Show typing indicator
    const messagesContainer = document.getElementById('analysis-chat-messages');
    const typingDiv = document.createElement('div');
    typingDiv.className = 'flex items-start gap-3 typing-indicator';
    typingDiv.innerHTML = `
        <div class="w-8 h-8 rounded-full bg-purple-100 flex items-center justify-center flex-shrink-0">
            <i class="fas fa-robot text-purple-600 text-sm"></i>
        </div>
        <div class="flex-1 bg-gray-100 rounded-lg p-3">
            <div class="text-sm text-gray-600">Analyzing visualizations...</div>
        </div>
    `;
    messagesContainer.appendChild(typingDiv);
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
    
    try {
        // Filter to only include charts (visualizations with chart_data metadata)
        const vizList = visualizations[scenarioId] || [];
        const chartVizList = vizList.filter(viz => 
            viz.metadata && viz.metadata.chart_data
        );
        
        let contextMessage = message;
        
        // Check if user is asking for task generation
        const isTaskRequest = /generate|suggest|create|give me|show me.*task/i.test(message);
        
        if (isTaskRequest && chartVizList.length > 0) {
            contextMessage += '\n\nChart Visualization Metadata:\n';
            chartVizList.forEach((viz, index) => {
                contextMessage += `\n${index + 1}. ${viz.description} (${viz.type})`;
                if (viz.metadata.user_query) {
                    contextMessage += `\n   Original Query: ${viz.metadata.user_query}`;
                }
                if (viz.metadata.sql_query) {
                    contextMessage += `\n   SQL Query: ${viz.metadata.sql_query}`;
                }
                if (viz.metadata.chart_data) {
                    contextMessage += `\n   Chart Data: ${JSON.stringify(viz.metadata.chart_data)}`;
                }
            });
            contextMessage += '\n\nPlease analyze the chart visualizations and suggest a JSON list of high-level tasks with subtasks. Format: [{"title": "Task name", "subtasks": ["subtask 1", "subtask 2"], "source": "Visualization #X: description"}]';
        } else if (isTaskRequest && chartVizList.length === 0) {
            contextMessage += '\n\nNote: There are no chart visualizations available yet. Please create some charts first before requesting task generation.';
        }
        
        // Send to Analysis Assistant endpoint
        const response = await fetch('http://localhost:6001/api/analysis-chat', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ message: contextMessage })
        });
        
        const data = await response.json();
        
        // Remove typing indicator
        messagesContainer.removeChild(typingDiv);
        
        // Try to extract JSON tasks from response
        let extractedTasks = null;
        if (isTaskRequest) {
            extractedTasks = extractTasksFromResponse(data.response);
        }
        
        // Remove JSON from the response text before displaying
        let displayResponse = data.response;
        if (extractedTasks) {
            // Find and remove the JSON array from the response
            const arrayStart = data.response.indexOf('[');
            if (arrayStart !== -1) {
                // Find the matching closing bracket
                let bracketCount = 0;
                let arrayEnd = -1;
                for (let i = arrayStart; i < data.response.length; i++) {
                    if (data.response[i] === '[') bracketCount++;
                    if (data.response[i] === ']') {
                        bracketCount--;
                        if (bracketCount === 0) {
                            arrayEnd = i + 1;
                            break;
                        }
                    }
                }
                if (arrayEnd !== -1) {
                    displayResponse = data.response.substring(0, arrayStart) + data.response.substring(arrayEnd);
                    displayResponse = displayResponse.trim();
                }
            }
        }
        
        // Add AI response (without JSON)
        analysisChatMessages[scenarioId].push({
            role: 'assistant',
            content: displayResponse,
            timestamp: new Date().toISOString(),
            hasTasks: extractedTasks !== null
        });
        
        renderAnalysisChatMessages();
        
        // If tasks were found, show approval modal
        if (extractedTasks && extractedTasks.length > 0) {
            pendingTasksFromAI = extractedTasks;
            showTaskApprovalModal(extractedTasks);
        }
        
    } catch (error) {
        console.error('Error sending analysis chat message:', error);
        messagesContainer.removeChild(typingDiv);
        showNotification('Error communicating with AI', 'error');
    }
}

// Extract tasks from AI response
function extractTasksFromResponse(responseText) {
    try {
        // Log the response for debugging
        console.log('Attempting to extract tasks from response:', responseText);
        
        // Find the start of the JSON array
        const arrayStart = responseText.indexOf('[');
        if (arrayStart === -1) {
            console.log('No JSON array found in response');
            return null;
        }
        
        // Extract everything from [ to the end and try to parse
        const jsonCandidate = responseText.substring(arrayStart);
        
        // Find the matching closing bracket
        let bracketCount = 0;
        let arrayEnd = -1;
        for (let i = 0; i < jsonCandidate.length; i++) {
            if (jsonCandidate[i] === '[') bracketCount++;
            if (jsonCandidate[i] === ']') {
                bracketCount--;
                if (bracketCount === 0) {
                    arrayEnd = i + 1;
                    break;
                }
            }
        }
        
        if (arrayEnd === -1) {
            console.log('No closing bracket found for JSON array');
            return null;
        }
        
        const jsonString = jsonCandidate.substring(0, arrayEnd);
        console.log('Found JSON string:', jsonString);
        
        const tasksArray = JSON.parse(jsonString);
        
        // Validate structure
        if (Array.isArray(tasksArray) && tasksArray.length > 0 && tasksArray.every(t => t.title)) {
            console.log('Successfully extracted tasks:', tasksArray);
            return tasksArray;
        }
        
        console.log('JSON array does not have valid task structure');
    } catch (e) {
        console.error('Failed to extract tasks from response:', e);
        console.error('Response text was:', responseText);
    }
    return null;
}

// Show task approval modal
function showTaskApprovalModal(tasks) {
    const container = document.getElementById('pending-tasks-list');
    container.innerHTML = '';
    
    tasks.forEach((task, index) => {
        const taskDiv = document.createElement('div');
        taskDiv.className = 'border border-gray-200 rounded-lg p-4 bg-white';
        
        let subtasksHTML = '';
        if (task.subtasks && task.subtasks.length > 0) {
            subtasksHTML = `
                <ul class="mt-2 ml-6 space-y-1">
                    ${task.subtasks.map(st => `<li class="text-sm text-gray-600 flex items-start gap-2"><i class="fas fa-arrow-turn-up fa-rotate-90 text-gray-400 text-xs mt-1"></i><span>${st}</span></li>`).join('')}
                </ul>
            `;
        }
        
        let sourceHTML = '';
        if (task.source) {
            sourceHTML = `
                <div class="mt-2 pt-2 border-t border-gray-200">
                    <div class="text-xs text-gray-500 flex items-start gap-1">
                        <i class="fas fa-link mt-0.5"></i>
                        <span>${task.source}</span>
                    </div>
                </div>
            `;
        }
        
        taskDiv.innerHTML = `
            <div class="flex items-start gap-3">
                <div class="flex-1">
                    <div class="font-medium text-gray-900">${task.title}</div>
                    ${subtasksHTML}
                    ${sourceHTML}
                </div>
            </div>
        `;
        
        container.appendChild(taskDiv);
    });
    
    showModal('approve-tasks-modal');
}

// Approve tasks
function approveTasks() {
    const scenarioId = scenarios[currentScenarioIndex]?.id;
    if (!scenarioId || !pendingTasksFromAI) return;
    
    if (!tasks[scenarioId]) {
        tasks[scenarioId] = [];
    }
    
    pendingTasksFromAI.forEach(task => {
        tasks[scenarioId].push({
            id: Date.now() + Math.random(),
            title: task.title,
            subtasks: task.subtasks || [],
            source: task.source || '',
            createdAt: new Date().toISOString()
        });
    });
    
    pendingTasksFromAI = null;
    renderTasksTable();
    closeModal('approve-tasks-modal');
    showNotification('Tasks added successfully!', 'success');
}

// Debug mode: Check and populate tasks
async function checkDebugModeAndPopulateTasks() {
    const scenarioId = scenarios[currentScenarioIndex]?.id;
    console.log('checkDebugModeAndPopulateTasks - scenarioId:', scenarioId);
    
    if (!scenarioId) {
        console.log('No scenario ID, returning');
        return;
    }
    
    // Only populate if tasks don't exist for this scenario
    if (tasks[scenarioId] && tasks[scenarioId].length > 0) {
        console.log('Tasks already exist for this scenario, skipping debug population');
        return;
    }
    
    try {
        console.log('Fetching debug mode status...');
        const response = await fetch('http://localhost:6001/api/debug');
        const data = await response.json();
        console.log('Debug mode response:', data);
        
        if (data.debug) {
            console.log('DEBUG mode enabled - Populating sample tasks');
            
            if (!tasks[scenarioId]) {
                tasks[scenarioId] = [];
            }
            
            // Sample debug tasks
            const debugTasks = [
                {
                    id: Date.now() + 1,
                    title: 'Investigate biometric authentication failures',
                    subtasks: [
                        'Review server logs for failed login attempts',
                        'Analyze error patterns and common failure points',
                        'Test biometric sensors on different devices'
                    ],
                    source: 'Debug: Sample task for testing',
                    createdAt: new Date().toISOString()
                },
                {
                    id: Date.now() + 2,
                    title: 'Improve user onboarding for biometric setup',
                    subtasks: [
                        'Create step-by-step tutorial for biometric enrollment',
                        'Add troubleshooting tips for common setup issues',
                        'Implement fallback authentication methods'
                    ],
                    source: 'Debug: Sample task for testing',
                    createdAt: new Date().toISOString()
                },
                {
                    id: Date.now() + 3,
                    title: 'Optimize database query performance',
                    subtasks: [
                        'Identify slow-running queries in production',
                        'Add appropriate indexes to frequently queried columns',
                        'Implement query result caching for common requests'
                    ],
                    source: 'Debug: Sample task for testing',
                    createdAt: new Date().toISOString()
                }
            ];
            
            tasks[scenarioId] = debugTasks;
            console.log('Populated debug tasks:', tasks[scenarioId]);
        } else {
            console.log('DEBUG mode is disabled');
        }
    } catch (error) {
        console.error('Error checking debug mode:', error);
    }
}

// Reject tasks
function rejectTasks() {
    pendingTasksFromAI = null;
    closeModal('approve-tasks-modal');
    showNotification('Tasks rejected', 'info');
}

// Render analysis chat messages
function renderAnalysisChatMessages() {
    const scenarioId = scenarios[currentScenarioIndex]?.id;
    const container = document.getElementById('analysis-chat-messages');
    
    if (!container || !scenarioId) return;
    
    const messages = analysisChatMessages[scenarioId] || [];
    
    if (messages.length === 0) {
        container.innerHTML = `
            <div class="text-sm text-gray-500 text-center py-4">
                Ask questions about your visualizations and data...
            </div>
        `;
        return;
    }
    
    container.innerHTML = '';
    
    messages.forEach(msg => {
        const messageDiv = document.createElement('div');
        messageDiv.className = 'flex items-start gap-3';
        
        if (msg.role === 'user') {
            messageDiv.innerHTML = `
                <div class="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0">
                    <i class="fas fa-user text-blue-600 text-sm"></i>
                </div>
                <div class="flex-1 bg-blue-50 rounded-lg p-3">
                    <div class="text-sm text-gray-900">${msg.content}</div>
                </div>
            `;
        } else {
            messageDiv.innerHTML = `
                <div class="w-8 h-8 rounded-full bg-purple-100 flex items-center justify-center flex-shrink-0">
                    <i class="fas fa-robot text-purple-600 text-sm"></i>
                </div>
                <div class="flex-1 bg-gray-100 rounded-lg p-3">
                    <div class="text-sm text-gray-900">${msg.content}</div>
                </div>
            `;
        }
        
        container.appendChild(messageDiv);
    });
    
    container.scrollTop = container.scrollHeight;
}

// Setup task modal
function setupTaskModal() {
    const saveTaskBtn = document.getElementById('save-task');
    const cancelTaskBtn = document.getElementById('cancel-task');
    const approveTasksBtn = document.getElementById('approve-tasks');
    const rejectTasksBtn = document.getElementById('reject-tasks');
    
    if (saveTaskBtn) {
        saveTaskBtn.addEventListener('click', saveTask);
    }
    
    if (cancelTaskBtn) {
        cancelTaskBtn.addEventListener('click', () => closeModal('task-modal'));
    }
    
    if (approveTasksBtn) {
        approveTasksBtn.addEventListener('click', approveTasks);
    }
    
    if (rejectTasksBtn) {
        rejectTasksBtn.addEventListener('click', rejectTasks);
    }
}

// Setup analysis chat
function setupAnalysisChat() {
    const sendBtn = document.getElementById('analysis-send-chat-btn');
    const input = document.getElementById('analysis-chat-input');
    
    if (sendBtn) {
        sendBtn.addEventListener('click', sendAnalysisChatMessage);
    }
    
    if (input) {
        input.addEventListener('keypress', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendAnalysisChatMessage();
            }
        });
    }
}

