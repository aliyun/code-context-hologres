// Updated options script with Hologres configuration support

// Helper function to add debug info
function addDebugInfo(message: string) {
    const debugContent = document.getElementById('debug-content');
    if (debugContent) {
        const timestamp = new Date().toLocaleTimeString();
        const entry = document.createElement('div');
        entry.textContent = `[${timestamp}] ${message}`;
        debugContent.appendChild(entry);
    }
    console.log(message);
}

function saveOptions() {
    const tokenInput = document.getElementById('github-token') as HTMLInputElement;
    const openaiInput = document.getElementById('openai-token') as HTMLInputElement;

    // OpenAI configuration inputs
    const openaiBaseUrlInput = document.getElementById('openai-base-url') as HTMLInputElement;
    const embeddingModelInput = document.getElementById('embedding-model') as HTMLInputElement;
    const embeddingBatchSizeInput = document.getElementById('embedding-batch-size') as HTMLInputElement;

    // Hologres configuration inputs
    const hologresHostInput = document.getElementById('hologres-host') as HTMLInputElement;
    const hologresPortInput = document.getElementById('hologres-port') as HTMLInputElement;
    const hologresDatabaseInput = document.getElementById('hologres-database') as HTMLInputElement;
    const hologresUserInput = document.getElementById('hologres-user') as HTMLInputElement;
    const hologresPasswordInput = document.getElementById('hologres-password') as HTMLInputElement;
    const proxyEndpointInput = document.getElementById('proxy-endpoint') as HTMLInputElement;

    if (tokenInput) {
        const token = tokenInput.value;
        const openaiToken = openaiInput.value;

        // OpenAI configuration
        const openaiBaseUrl = openaiBaseUrlInput.value;
        const embeddingModel = embeddingModelInput.value || 'text-embedding-3-small';
        const embeddingBatchSize = parseInt(embeddingBatchSizeInput.value) || 100;

        // Hologres configuration
        const hologresHost = hologresHostInput.value;
        const hologresPort = parseInt(hologresPortInput.value) || 80;
        const hologresDatabase = hologresDatabaseInput.value;
        const hologresUser = hologresUserInput.value;
        const hologresPassword = hologresPasswordInput.value;
        const proxyEndpoint = proxyEndpointInput.value;

        addDebugInfo(`Saving settings: githubToken=${token ? '***' : 'empty'}, openaiToken=${openaiToken ? '***' : 'empty'}, embeddingModel=${embeddingModel}, proxyEndpoint=${proxyEndpoint || 'empty'}`);

        chrome.storage.sync.set({
            githubToken: token,
            openaiToken: openaiToken,
            openaiBaseUrl: openaiBaseUrl,
            embeddingModel: embeddingModel,
            embeddingBatchSize: embeddingBatchSize,
            hologresHost: hologresHost,
            hologresPort: hologresPort,
            hologresDatabase: hologresDatabase,
            hologresUser: hologresUser,
            hologresPassword: hologresPassword,
            proxyEndpoint: proxyEndpoint
        }, () => {
            if (chrome.runtime.lastError) {
                const errorMsg = `Error saving settings: ${chrome.runtime.lastError.message}`;
                addDebugInfo(errorMsg);

                const errorFlash = document.getElementById('save-error');
                if (errorFlash) {
                    errorFlash.textContent = errorMsg;
                    errorFlash.style.display = 'block';
                    setTimeout(() => {
                        errorFlash.style.display = 'none';
                    }, 5000);
                }
                return;
            }

            addDebugInfo('Settings saved successfully');

            const successFlash = document.getElementById('save-success');
            if (successFlash) {
                successFlash.style.display = 'block';
                setTimeout(() => {
                    successFlash.style.display = 'none';
                }, 3000);
            }

            chrome.storage.sync.get(['githubToken', 'openaiToken', 'hologresHost'], (items) => {
                addDebugInfo(`Verified tokens saved: githubToken=${items.githubToken ? '***' : 'empty'}, openaiToken=${items.openaiToken ? '***' : 'empty'}, hologresHost=${items.hologresHost || 'empty'}`);
            });
        });
    }
}

function restoreOptions() {
    addDebugInfo('Restoring options...');

    if (!chrome.storage || !chrome.storage.sync) {
        addDebugInfo('ERROR: chrome.storage.sync is not available!');
        return;
    }

    chrome.storage.sync.get({
        githubToken: '',
        openaiToken: '',
        openaiBaseUrl: '',
        embeddingModel: 'text-embedding-3-small',
        embeddingBatchSize: 100,
        hologresHost: '',
        hologresPort: 80,
        hologresDatabase: '',
        hologresUser: '',
        hologresPassword: '',
        proxyEndpoint: ''
    }, (items) => {
        if (chrome.runtime.lastError) {
            addDebugInfo(`Error loading settings: ${chrome.runtime.lastError.message}`);
            return;
        }

        addDebugInfo(`Restoring options: githubToken=${items.githubToken ? '***' : 'empty'}, openaiToken=${items.openaiToken ? '***' : 'empty'}, embeddingModel=${items.embeddingModel}, proxyEndpoint=${items.proxyEndpoint || 'empty'}`);

        const githubTokenInput = document.getElementById('github-token') as HTMLInputElement;
        const openaiTokenInput = document.getElementById('openai-token') as HTMLInputElement;

        const openaiBaseUrlInput = document.getElementById('openai-base-url') as HTMLInputElement;
        const embeddingModelInput = document.getElementById('embedding-model') as HTMLInputElement;
        const embeddingBatchSizeInput = document.getElementById('embedding-batch-size') as HTMLInputElement;

        const hologresHostInput = document.getElementById('hologres-host') as HTMLInputElement;
        const hologresPortInput = document.getElementById('hologres-port') as HTMLInputElement;
        const hologresDatabaseInput = document.getElementById('hologres-database') as HTMLInputElement;
        const hologresUserInput = document.getElementById('hologres-user') as HTMLInputElement;
        const hologresPasswordInput = document.getElementById('hologres-password') as HTMLInputElement;
        const proxyEndpointInput = document.getElementById('proxy-endpoint') as HTMLInputElement;

        if (githubTokenInput) githubTokenInput.value = items.githubToken || '';
        if (openaiTokenInput) openaiTokenInput.value = items.openaiToken || '';

        if (openaiBaseUrlInput) openaiBaseUrlInput.value = items.openaiBaseUrl || '';
        if (embeddingModelInput) embeddingModelInput.value = items.embeddingModel || 'text-embedding-3-small';
        if (embeddingBatchSizeInput) embeddingBatchSizeInput.value = items.embeddingBatchSize || '100';

        if (hologresHostInput) hologresHostInput.value = items.hologresHost || '';
        if (hologresPortInput) hologresPortInput.value = items.hologresPort || '80';
        if (hologresDatabaseInput) hologresDatabaseInput.value = items.hologresDatabase || '';
        if (hologresUserInput) hologresUserInput.value = items.hologresUser || '';
        if (hologresPasswordInput) hologresPasswordInput.value = items.hologresPassword || '';
        if (proxyEndpointInput) proxyEndpointInput.value = items.proxyEndpoint || '';
    });
}

function testHologresConnection() {
    addDebugInfo('Testing Hologres connection...');

    const resultSpan = document.getElementById('hologres-test-result');
    const testButton = document.getElementById('test-hologres') as HTMLButtonElement;

    if (resultSpan) {
        resultSpan.textContent = 'Testing connection...';
        resultSpan.className = 'color-fg-muted text-small connection-status';
    }

    if (testButton) {
        testButton.disabled = true;
        testButton.textContent = 'Testing...';
    }

    const hologresHostInput = document.getElementById('hologres-host') as HTMLInputElement;
    const host = hologresHostInput.value;

    if (!host) {
        if (resultSpan) {
            resultSpan.textContent = 'Please enter a Hologres host address';
            resultSpan.className = 'color-fg-danger text-small connection-status';
        }
        if (testButton) {
            testButton.disabled = false;
            testButton.textContent = 'Test Hologres Connection';
        }
        return;
    }

    // Save current form values first, then test
    saveOptions();

    setTimeout(() => {
        chrome.runtime.sendMessage({
            action: 'testHologresConnection'
        }, (response) => {
            if (testButton) {
                testButton.disabled = false;
                testButton.textContent = 'Test Hologres Connection';
            }

            if (chrome.runtime.lastError) {
                const errorMsg = `Connection test failed: ${chrome.runtime.lastError.message}`;
                addDebugInfo(errorMsg);
                if (resultSpan) {
                    resultSpan.textContent = errorMsg;
                    resultSpan.className = 'color-fg-danger text-small connection-status';
                }
                return;
            }

            if (response && response.success) {
                if (response.connected) {
                    addDebugInfo('Hologres connection successful');
                    if (resultSpan) {
                        resultSpan.textContent = 'Connection successful';
                        resultSpan.className = 'color-fg-success text-small connection-status';
                    }
                } else {
                    addDebugInfo('Hologres connection failed');
                    if (resultSpan) {
                        resultSpan.textContent = 'Connection failed';
                        resultSpan.className = 'color-fg-danger text-small connection-status';
                    }
                }
            } else {
                const errorMsg = response ? (response.error || 'Unknown error') : 'No response from background script';
                addDebugInfo(`Connection test error: ${errorMsg}`);
                if (resultSpan) {
                    resultSpan.textContent = `Error: ${errorMsg}`;
                    resultSpan.className = 'color-fg-danger text-small connection-status';
                }
            }
        });
    }, 500);
}

function toggleDebug() {
    const debugArea = document.getElementById('debug-area');
    const toggleButton = document.getElementById('toggle-debug') as HTMLButtonElement;

    if (debugArea && toggleButton) {
        if (debugArea.style.display === 'none' || debugArea.style.display === '') {
            debugArea.style.display = 'block';
            toggleButton.textContent = 'Hide Debug Info';
            addDebugInfo('Debug area shown');
        } else {
            debugArea.style.display = 'none';
            toggleButton.textContent = 'Show Debug Info';
        }
    }
}

// Event listeners
document.addEventListener('DOMContentLoaded', () => {
    addDebugInfo('Options page loaded');
    restoreOptions();

    const saveButton = document.getElementById('save');
    const toggleButton = document.getElementById('toggle-debug');
    const testHologresButton = document.getElementById('test-hologres');

    if (saveButton) {
        saveButton.addEventListener('click', saveOptions);
    }

    if (toggleButton) {
        toggleButton.addEventListener('click', toggleDebug);
    }

    if (testHologresButton) {
        testHologresButton.addEventListener('click', testHologresConnection);
    }

    let saveTimeout: number;
    const inputs = document.querySelectorAll('input');
    inputs.forEach(input => {
        input.addEventListener('input', () => {
            clearTimeout(saveTimeout);
            saveTimeout = window.setTimeout(() => {
                addDebugInfo(`Auto-saving due to change in ${input.id}`);
            }, 1000);
        });
    });
});
