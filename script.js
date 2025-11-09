// State Management
let scenarios = [];
let currentScenarioIndex = -1;
let currentPage = 'visualization'; // 'visualization' or 'analysis'

// DOM Elements
const landingPage = document.getElementById('landing-page');
const createWorkItemBox = document.querySelector('.create-work-item-box');
const dialogOverlay = document.getElementById('dialog-overlay');
const dialogContent = document.getElementById('dialog-content');
const workItemDescriptionInput = document.getElementById('work-item-description');
const cancelBtn = document.getElementById('cancel-btn');
const createBtn = document.getElementById('create-btn');
const dialogCloseX = document.getElementById('dialog-close-x');
const dashboard = document.getElementById('dashboard');
const tabsContainer = document.getElementById('tabs-container');
const addTabBtn = document.getElementById('add-tab-btn');
const fileBtn = document.getElementById('file-btn');
const fileMenu = document.getElementById('file-menu');
const saveScenarioBtn = document.getElementById('save-scenario-btn');
const loadScenarioBtn = document.getElementById('load-scenario-btn');
const workItemDisplay = document.getElementById('work-item-display');
const visualizationBench = document.getElementById('visualization-bench');
const analysisBench = document.getElementById('analysis-bench');
const toAnalysisBtn = document.getElementById('to-analysis-btn');
const toVisualizationBtn = document.getElementById('to-visualization-btn');
const currentTimeEl = document.getElementById('current-time');

// Initialize
init();

function init() {
    setupEventListeners();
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
    
    // Work item description sync
    workItemDisplay.addEventListener('input', updateCurrentScenarioDescription);
    
    // Page navigation
    toAnalysisBtn.addEventListener('click', () => navigateToPage('analysis'));
    toVisualizationBtn.addEventListener('click', () => navigateToPage('visualization'));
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
        showNotification('Please enter a description for the work item.', 'error');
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
    showNotification('Work item created successfully!', 'success');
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
        title = 'Work Item ' + (scenarios.length + 1);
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
    if (currentScenarioIndex >= 0 && scenarios[currentScenarioIndex]) {
        workItemDisplay.value = scenarios[currentScenarioIndex].description;
    } else {
        workItemDisplay.value = '';
    }
}

function updateCurrentScenarioDescription() {
    if (currentScenarioIndex >= 0 && scenarios[currentScenarioIndex]) {
        scenarios[currentScenarioIndex].description = workItemDisplay.value;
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
        // Moving from visualization to analysis
        visualizationBench.classList.remove('active');
        visualizationBench.classList.add('slide-left');
        analysisBench.classList.add('active');
        analysisBench.classList.remove('translate-x-full');
    } else {
        // Moving from analysis to visualization
        analysisBench.classList.remove('active');
        analysisBench.classList.add('translate-x-full');
        visualizationBench.classList.remove('slide-left');
        visualizationBench.classList.add('active');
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
    
    // Ctrl/Cmd + N for new work item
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
    }
});
