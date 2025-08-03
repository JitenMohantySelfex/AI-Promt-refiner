class PromptRefiner {
    constructor() {
        this.initializeElements();
        this.loadSavedData();
        this.bindEvents();
        this.rateLimitManager = new RateLimitManager();
    }

    initializeElements() {
        this.elements = {
            projectName: document.getElementById('projectName'),
            problemDescription: document.getElementById('problemDescription'),
            techStack: document.getElementById('techStack'),
            apiKey: document.getElementById('apiKey'),
            generateBtn: document.getElementById('generateBtn'),
            btnText: document.querySelector('.btn-text'),
            btnLoading: document.querySelector('.btn-loading'),
            errorMessage: document.getElementById('errorMessage'),
            outputSection: document.getElementById('outputSection'),
            outputContent: document.getElementById('outputContent'),
            copyBtn: document.getElementById('copyBtn'),
            settingsBtn: document.getElementById('settingsBtn')
        };
        
        // Add rate limit display
        this.addRateLimitDisplay();
    }

    addRateLimitDisplay() {
        const rateLimitDiv = document.createElement('div');
        rateLimitDiv.id = 'rateLimitStatus';
        rateLimitDiv.className = 'rate-limit-status';
        rateLimitDiv.innerHTML = `
            <div class="rate-limit-info">
                <span class="rate-limit-label">API Usage:</span>
                <span class="rate-limit-count" id="dailyCount">0/1500 today</span>
                <span class="rate-limit-minute" id="minuteCount">0/15 per min</span>
            </div>
        `;
        
        // Insert after API key field
        this.elements.apiKey.parentNode.insertAdjacentElement('afterend', rateLimitDiv);
    }

    async loadSavedData() {
        try {
            const result = await chrome.storage.local.get([
                'projectName', 'problemDescription', 'techStack', 'apiKey',
                'dailyRequestCount', 'lastRequestDate', 'minuteRequestCount', 'lastMinuteReset'
            ]);
            
            if (result.projectName) this.elements.projectName.value = result.projectName;
            if (result.problemDescription) this.elements.problemDescription.value = result.problemDescription;
            if (result.techStack) this.elements.techStack.value = result.techStack;
            if (result.apiKey) this.elements.apiKey.value = result.apiKey;
            
            // Update rate limit display
            this.updateRateLimitDisplay(result);
        } catch (error) {
            console.error('Error loading saved data:', error);
        }
    }

    updateRateLimitDisplay(data = {}) {
        const today = new Date().toDateString();
        const dailyCount = (data.lastRequestDate === today) ? (data.dailyRequestCount || 0) : 0;
        const minuteCount = this.rateLimitManager.getCurrentMinuteCount(data);
        
        document.getElementById('dailyCount').textContent = `${dailyCount}/1500 today`;
        document.getElementById('minuteCount').textContent = `${minuteCount}/15 per min`;
        
        // Color coding
        const dailyElement = document.getElementById('dailyCount');
        const minuteElement = document.getElementById('minuteCount');
        
        if (dailyCount > 1400) dailyElement.style.color = '#dc2626';
        else if (dailyCount > 1200) dailyElement.style.color = '#f59e0b';
        else dailyElement.style.color = '#059669';
        
        if (minuteCount > 12) minuteElement.style.color = '#dc2626';
        else if (minuteCount > 10) minuteElement.style.color = '#f59e0b';
        else minuteElement.style.color = '#059669';
    }

    async saveData() {
        try {
            await chrome.storage.local.set({
                projectName: this.elements.projectName.value,
                problemDescription: this.elements.problemDescription.value,
                techStack: this.elements.techStack.value,
                apiKey: this.elements.apiKey.value
            });
        } catch (error) {
            console.error('Error saving data:', error);
        }
    }

    bindEvents() {
        this.elements.generateBtn.addEventListener('click', () => this.generatePrompt());
        this.elements.copyBtn.addEventListener('click', () => this.copyToClipboard());
        this.elements.settingsBtn.addEventListener('click', () => this.openSettings());

        // Save data on input change
        [this.elements.projectName, this.elements.problemDescription, 
         this.elements.techStack, this.elements.apiKey].forEach(element => {
            element.addEventListener('input', () => this.saveData());
        });

        // Enter key to generate
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && e.ctrlKey) {
                this.generatePrompt();
            }
        });
    }

    validateInputs() {
        const projectName = this.elements.projectName.value.trim();
        const problemDescription = this.elements.problemDescription.value.trim();
        const techStack = this.elements.techStack.value.trim();
        const apiKey = this.elements.apiKey.value.trim();

        if (!projectName) return 'Please enter a project name';
        if (!problemDescription) return 'Please describe the problem to solve';
        if (!techStack) return 'Please specify your tech stack';
        if (!apiKey) return 'Please enter your Gemini API key';

        return null;
    }

    async checkRateLimit() {
        const canProceed = await this.rateLimitManager.checkRateLimit();
        if (!canProceed.allowed) {
            return `Rate limit exceeded: ${canProceed.message}. Please wait ${canProceed.waitTime}.`;
        }
        return null;
    }

    showError(message) {
        this.elements.errorMessage.innerHTML = `
            <div class="error-content">
                <strong>⚠️ Error:</strong> ${message}
                ${message.includes('rate limit') ? '<br><small>💡 Tip: Free API has 15 requests/minute and 1500/day limits</small>' : ''}
            </div>
        `;
        this.elements.errorMessage.style.display = 'block';
        setTimeout(() => {
            this.elements.errorMessage.style.display = 'none';
        }, 8000);
    }

    setLoading(loading) {
        this.elements.generateBtn.disabled = loading;
        this.elements.btnText.style.display = loading ? 'none' : 'inline';
        this.elements.btnLoading.style.display = loading ? 'inline-flex' : 'none';
    }

    async generatePrompt() {
        const validationError = this.validateInputs();
        if (validationError) {
            this.showError(validationError);
            return;
        }

        const rateLimitError = await this.checkRateLimit();
        if (rateLimitError) {
            this.showError(rateLimitError);
            return;
        }

        this.setLoading(true);

        try {
            // Optimized prompt for free API (shorter to save tokens)
            const prompt = `Create a refined AI prompt for this project:

Project: ${this.elements.projectName.value.trim()}
Problem: ${this.elements.problemDescription.value.trim()}
Tech: ${this.elements.techStack.value.trim()}

Requirements:
- Single paragraph
- Action-oriented (Build/Create/Generate)
- Tech-specific language
- No fluff
- Ready to use

Return only the refined prompt.`;

            const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${this.elements.apiKey.value.trim()}`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    contents: [{
                        parts: [{
                            text: prompt
                        }]
                    }],
                    generationConfig: {
                        maxOutputTokens: 500, // Limit output to save tokens
                        temperature: 0.7
                    }
                })
            });

            if (!response.ok) {
                if (response.status === 429) {
                    throw new Error('Rate limit exceeded. Free API allows 15 requests/minute and 1500/day. Please wait and try again.');
                } else if (response.status === 400) {
                    throw new Error('Invalid request. Check your API key and try again.');
                } else if (response.status === 403) {
                    throw new Error('API key invalid or billing not enabled. Get a new key from Google AI Studio.');
                } else {
                    throw new Error(`API Error: ${response.status} - ${response.statusText}`);
                }
            }

            const data = await response.json();
            
            if (data.candidates && data.candidates[0] && data.candidates[0].content) {
                const generatedPrompt = data.candidates[0].content.parts[0].text.trim();
                this.displayResult(generatedPrompt);
                
                // Update rate limit counters
                await this.rateLimitManager.recordRequest();
                await this.loadSavedData(); // Refresh rate limit display
            } else {
                throw new Error('No content generated. Try rephrasing your input.');
            }
        } catch (error) {
            console.error('Error generating prompt:', error);
            this.showError(error.message);
        } finally {
            this.setLoading(false);
        }
    }

    displayResult(prompt) {
        this.elements.outputContent.textContent = prompt;
        this.elements.outputSection.style.display = 'block';
        
        // Scroll to output
        this.elements.outputSection.scrollIntoView({ behavior: 'smooth' });
    }

    async copyToClipboard() {
        try {
            await navigator.clipboard.writeText(this.elements.outputContent.textContent);
            
            const copyIcon = this.elements.copyBtn.querySelector('.copy-icon');
            const copyText = this.elements.copyBtn.querySelector('.copy-text');
            
            copyIcon.textContent = '✅';
            copyText.textContent = 'Copied!';
            this.elements.copyBtn.classList.add('copied');
            
            setTimeout(() => {
                copyIcon.textContent = '📋';
                copyText.textContent = 'Copy';
                this.elements.copyBtn.classList.remove('copied');
            }, 2000);
        } catch (error) {
            console.error('Failed to copy:', error);
            this.showError('Failed to copy to clipboard');
        }
    }

    openSettings() {
        chrome.tabs.create({ 
            url: 'https://aistudio.google.com/app/apikey' 
        });
    }
}

// Rate Limit Manager Class
class RateLimitManager {
    async checkRateLimit() {
        const data = await chrome.storage.local.get([
            'dailyRequestCount', 'lastRequestDate', 'minuteRequestCount', 'lastMinuteReset'
        ]);
        
        const today = new Date().toDateString();
        const currentMinute = Math.floor(Date.now() / 60000);
        
        // Check daily limit
        const dailyCount = (data.lastRequestDate === today) ? (data.dailyRequestCount || 0) : 0;
        if (dailyCount >= 1500) {
            return {
                allowed: false,
                message: 'Daily limit reached (1500 requests)',
                waitTime: 'until tomorrow'
            };
        }
        
        // Check minute limit
        const minuteCount = (data.lastMinuteReset === currentMinute) ? (data.minuteRequestCount || 0) : 0;
        if (minuteCount >= 15) {
            const waitSeconds = 60 - (Math.floor(Date.now() / 1000) % 60);
            return {
                allowed: false,
                message: 'Minute limit reached (15 requests/minute)',
                waitTime: `${waitSeconds} seconds`
            };
        }
        
        return { allowed: true };
    }
    
    async recordRequest() {
        const today = new Date().toDateString();
        const currentMinute = Math.floor(Date.now() / 60000);
        
        const data = await chrome.storage.local.get([
            'dailyRequestCount', 'lastRequestDate', 'minuteRequestCount', 'lastMinuteReset'
        ]);
        
        // Update daily count
        const dailyCount = (data.lastRequestDate === today) ? (data.dailyRequestCount || 0) + 1 : 1;
        
        // Update minute count
        const minuteCount = (data.lastMinuteReset === currentMinute) ? (data.minuteRequestCount || 0) + 1 : 1;
        
        await chrome.storage.local.set({
            dailyRequestCount: dailyCount,
            lastRequestDate: today,
            minuteRequestCount: minuteCount,
            lastMinuteReset: currentMinute
        });
    }
    
    getCurrentMinuteCount(data) {
        const currentMinute = Math.floor(Date.now() / 60000);
        return (data.lastMinuteReset === currentMinute) ? (data.minuteRequestCount || 0) : 0;
    }
}

// Initialize the extension when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    new PromptRefiner();
});