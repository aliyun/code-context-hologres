export interface HologresConfig {
    host: string;
    port?: number;
    database: string;
    user: string;
    password: string;
    proxyEndpoint?: string;
}

export interface ChromeStorageConfig {
    githubToken?: string;
    openaiToken?: string;
    hologresHost?: string;
    hologresPort?: number;
    hologresDatabase?: string;
    hologresUser?: string;
    hologresPassword?: string;
    proxyEndpoint?: string;
}

export class HologresConfigManager {
    /**
     * Get Hologres configuration from Chrome storage
     */
    static async getHologresConfig(): Promise<HologresConfig | null> {
        return new Promise((resolve) => {
            chrome.storage.sync.get([
                'hologresHost',
                'hologresPort',
                'hologresDatabase',
                'hologresUser',
                'hologresPassword',
                'proxyEndpoint'
            ], (items: ChromeStorageConfig) => {
                if (chrome.runtime.lastError) {
                    console.error('Error loading Hologres config:', chrome.runtime.lastError);
                    resolve(null);
                    return;
                }

                if (!items.hologresHost) {
                    resolve(null);
                    return;
                }

                const config: HologresConfig = {
                    host: items.hologresHost,
                    port: items.hologresPort || 80,
                    database: items.hologresDatabase || '',
                    user: items.hologresUser || '',
                    password: items.hologresPassword || '',
                    proxyEndpoint: items.proxyEndpoint || ''
                };

                resolve(config);
            });
        });
    }

    /**
     * Save Hologres configuration to Chrome storage
     */
    static async saveHologresConfig(config: HologresConfig): Promise<void> {
        return new Promise((resolve, reject) => {
            chrome.storage.sync.set({
                hologresHost: config.host,
                hologresPort: config.port || 80,
                hologresDatabase: config.database,
                hologresUser: config.user,
                hologresPassword: config.password
            }, () => {
                if (chrome.runtime.lastError) {
                    reject(chrome.runtime.lastError);
                } else {
                    resolve();
                }
            });
        });
    }

    /**
     * Get OpenAI configuration
     */
    static async getOpenAIConfig(): Promise<{ apiKey: string; model: string } | null> {
        return new Promise((resolve) => {
            chrome.storage.sync.get(['openaiToken'], (items: ChromeStorageConfig) => {
                if (chrome.runtime.lastError || !items.openaiToken) {
                    resolve(null);
                    return;
                }

                resolve({
                    apiKey: items.openaiToken,
                    model: 'text-embedding-3-small' // Default model
                });
            });
        });
    }

    /**
     * Validate Hologres configuration
     */
    static validateHologresConfig(config: HologresConfig): boolean {
        if (!config.host || !config.database || !config.user) {
            return false;
        }
        return true;
    }
}
