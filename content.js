// Content script for additional functionality (optional)
// This can be used to inject the refined prompt directly into web pages

class ContentScriptHandler {
    constructor() {
        this.setupMessageListener();
    }

    setupMessageListener() {
        chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
            if (request.action === 'insertPrompt') {
                this.insertPromptIntoPage(request.prompt);
                sendResponse({ success: true });
            }
        });
    }

    insertPromptIntoPage(prompt) {
        // Find common text input areas
        const selectors = [
            'textarea[placeholder*="prompt"]',
            'textarea[placeholder*="message"]',
            'input[type="text"][placeholder*="prompt"]',
            'div[contenteditable="true"]',
            'textarea:focus',
            'input[type="text"]:focus'
        ];

        let targetElement = null;
        
        for (const selector of selectors) {
            const element = document.querySelector(selector);
            if (element) {
                targetElement = element;
                break;
            }
        }

        if (targetElement) {
            if (targetElement.tagName === 'DIV') {
                targetElement.textContent = prompt;
            } else {
                targetElement.value = prompt;
            }
            
            // Dispatch input event to trigger any listeners
            targetElement.dispatchEvent(new Event('input', { bubbles: true }));
            targetElement.focus();
        }
    }
}

// Initialize content script
new ContentScriptHandler();