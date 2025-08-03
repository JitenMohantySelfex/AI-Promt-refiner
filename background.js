// Enhanced Background script for AI Prompt Refiner Chrome Extension

// Extension installation and updates
chrome.runtime.onInstalled.addListener((details) => {
    console.log('AI Prompt Refiner Extension installed/updated');
    
    // Handle different installation reasons
    if (details.reason === 'install') {
        // First time installation
        console.log('First time installation');
        
        // Set default values
        chrome.storage.local.set({
            extensionVersion: chrome.runtime.getManifest().version,
            installDate: new Date().toISOString(),
            usageCount: 0
        });
        
        // Optional: Open welcome page
        // chrome.tabs.create({
        //     url: 'https://your-website.com/welcome'
        // });
        
    } else if (details.reason === 'update') {
        console.log('Extension updated from version:', details.previousVersion);
        
        // Handle version updates
        chrome.storage.local.set({
            extensionVersion: chrome.runtime.getManifest().version,
            lastUpdateDate: new Date().toISOString()
        });
    }
});

// Handle extension startup
chrome.runtime.onStartup.addListener(() => {
    console.log('Chrome started, AI Prompt Refiner Extension ready');
});

// Handle extension icon click (though popup is default behavior)
chrome.action.onClicked.addListener((tab) => {
    console.log('Extension icon clicked on tab:', tab.url);
    // The popup will open automatically due to manifest configuration
    // This listener is mainly for logging or additional actions
});

// Handle keyboard shortcuts
chrome.commands.onCommand.addListener((command) => {
    console.log('Keyboard command received:', command);
    
    switch (command) {
        case 'open-prompt-refiner':
            // Note: chrome.action.openPopup() only works in Manifest V2
            // In Manifest V3, we need to use different approach
            chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
                if (tabs[0]) {
                    // Focus on the current tab and the popup will be triggered
                    chrome.tabs.update(tabs[0].id, { active: true });
                }
            });
            break;
        case 'quick-generate':
            // Send message to content script or popup if needed
            chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
                if (tabs[0]) {
                    chrome.tabs.sendMessage(tabs[0].id, {
                        action: 'quickGenerate'
                    }).catch(() => {
                        // Content script not available, ignore
                    });
                }
            });
            break;
    }
});

// Handle messages from popup or content scripts
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    console.log('Message received:', request);
    
    switch (request.action) {
        case 'incrementUsage':
            // Track usage statistics
            chrome.storage.local.get(['usageCount'], (result) => {
                const newCount = (result.usageCount || 0) + 1;
                chrome.storage.local.set({ 
                    usageCount: newCount,
                    lastUsedDate: new Date().toISOString()
                });
            });
            sendResponse({ success: true });
            break;
            
        case 'getStats':
            // Return usage statistics
            chrome.storage.local.get([
                'usageCount', 'installDate', 'lastUsedDate', 'extensionVersion'
            ], (result) => {
                sendResponse({
                    success: true,
                    stats: result
                });
            });
            return true; // Will respond asynchronously
            
        case 'openExternalLink':
            // Open external links
            if (request.url) {
                chrome.tabs.create({ url: request.url });
                sendResponse({ success: true });
            }
            break;
            
        case 'savePromptHistory':
            // Save generated prompts to history
            chrome.storage.local.get(['promptHistory'], (result) => {
                const history = result.promptHistory || [];
                history.unshift({
                    id: Date.now(),
                    projectName: request.projectName,
                    prompt: request.prompt,
                    timestamp: new Date().toISOString()
                });
                
                // Keep only last 10 prompts
                const limitedHistory = history.slice(0, 10);
                
                chrome.storage.local.set({ 
                    promptHistory: limitedHistory 
                }, () => {
                    sendResponse({ success: true });
                });
            });
            return true; // Will respond asynchronously
            
        case 'getPromptHistory':
            chrome.storage.local.get(['promptHistory'], (result) => {
                sendResponse({
                    success: true,
                    history: result.promptHistory || []
                });
            });
            return true; // Will respond asynchronously
    }
});

// Handle storage changes (optional debugging)
chrome.storage.onChanged.addListener((changes, namespace) => {
    console.log('Storage changed in', namespace, ':', changes);
});

// Context menu items (optional feature)
chrome.runtime.onInstalled.addListener(() => {
    // Create context menu for selected text
    chrome.contextMenus.create({
        id: 'refineSelectedText',
        title: 'Refine as AI Prompt',
        contexts: ['selection']
    });
});

// Handle context menu clicks
chrome.contextMenus.onClicked.addListener((info, tab) => {
    if (info.menuItemId === 'refineSelectedText') {
        // Send selected text to popup or content script
        chrome.tabs.sendMessage(tab.id, {
            action: 'prefillFromSelection',
            selectedText: info.selectionText
        }).catch(() => {
            // Store in background for popup to retrieve
            chrome.storage.local.set({
                selectedTextForPrompt: info.selectionText,
                selectedTextTimestamp: Date.now()
            });
        });
    }
});

// Alarm handling for cleanup tasks
chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === 'cleanup') {
        // Clean up old data periodically
        chrome.storage.local.get(['promptHistory'], (result) => {
            if (result.promptHistory) {
                // Remove prompts older than 30 days
                const thirtyDaysAgo = Date.now() - (30 * 24 * 60 * 60 * 1000);
                const filteredHistory = result.promptHistory.filter(item => 
                    new Date(item.timestamp).getTime() > thirtyDaysAgo
                );
                
                chrome.storage.local.set({ promptHistory: filteredHistory });
            }
        });
    }
});

// Set up periodic cleanup (runs once a day)
chrome.runtime.onInstalled.addListener(() => {
    chrome.alarms.create('cleanup', { 
        delayInMinutes: 1,
        periodInMinutes: 24 * 60 // 24 hours
    });
});

// Handle tab updates (optional - for content script injection)
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    if (changeInfo.status === 'complete' && tab.url) {
        // Inject content script into AI tool websites
        const aiSites = [
            'chat.openai.com',
            'bard.google.com',
            'claude.ai',
            'beta.character.ai'
        ];
        
        const isAISite = aiSites.some(site => tab.url.includes(site));
        
        if (isAISite) {
            // Content script will be injected automatically via manifest
            // But we can send a message to indicate this is an AI site
            setTimeout(() => {
                chrome.tabs.sendMessage(tabId, {
                    action: 'aiSiteDetected',
                    site: tab.url
                }).catch(() => {
                    // Content script not ready yet, ignore
                });
            }, 1000);
        }
    }
});

// Export functions for testing (if needed)
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        // Export any functions you want to test
    };
}