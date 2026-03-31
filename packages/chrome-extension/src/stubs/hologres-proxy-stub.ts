// Simplified types and implementation for Chrome extension environment
// This file provides the necessary types and a lightweight Hologres REST proxy implementation
// that can work in Chrome extension context without node-specific dependencies (like pg)

export interface VectorDocument {
    id: string;
    vector: number[];
    content: string;
    relativePath: string;
    startLine: number;
    endLine: number;
    fileExtension: string;
    metadata: Record<string, any>;
}

export interface SearchOptions {
    topK?: number;
    filter?: Record<string, any>;
    threshold?: number;
}

export interface VectorSearchResult {
    document: VectorDocument;
    score: number;
}

export interface HologresProxyConfig {
    host: string;
    port?: number;
    database: string;
    user: string;
    password: string;
    proxyEndpoint?: string;
}

/**
 * Hologres Vector Database proxy implementation for Chrome Extension
 * Since Chrome extensions cannot use PostgreSQL wire protocol directly,
 * this communicates through a REST proxy endpoint that translates
 * HTTP requests to Hologres SQL queries.
 */
export class HologresProxyDatabase {
    private config: HologresProxyConfig;
    private baseUrl: string;

    constructor(config: HologresProxyConfig) {
        this.config = config;

        // Use proxy endpoint if provided, otherwise construct from host
        let endpoint = config.proxyEndpoint || config.host;
        if (!endpoint.startsWith('http://') && !endpoint.startsWith('https://')) {
            endpoint = `http://${endpoint}`;
        }

        this.baseUrl = endpoint.replace(/\/$/, '') + '/api/hologres';
        console.log(`Connecting to Hologres proxy at: ${endpoint}`);
    }

    /**
     * Make HTTP request to Hologres REST proxy
     */
    private async makeRequest(endpoint: string, method: 'GET' | 'POST' = 'POST', data?: any): Promise<any> {
        const url = `${this.baseUrl}${endpoint}`;

        const headers: Record<string, string> = {
            'Content-Type': 'application/json',
            'Accept': 'application/json'
        };

        // Send Hologres credentials for proxy authentication
        if (this.config.user && this.config.password) {
            headers['Authorization'] = `Basic ${btoa(`${this.config.user}:${this.config.password}`)}`;
        }

        // Include database info in headers
        if (this.config.database) {
            headers['X-Hologres-Database'] = this.config.database;
        }

        // Include host and port for proxy to connect to correct Hologres instance
        if (this.config.host) {
            headers['X-Hologres-Host'] = this.config.host;
        }
        if (this.config.port) {
            headers['X-Hologres-Port'] = String(this.config.port);
        }

        const requestOptions: RequestInit = {
            method,
            headers,
        };

        if (data && method === 'POST') {
            requestOptions.body = JSON.stringify(data);
        }

        try {
            console.log(`Making request to: ${url}`);
            const response = await fetch(url, requestOptions);

            if (!response.ok) {
                const errorText = await response.text();
                console.error(`HTTP error ${response.status}: ${response.statusText}`, errorText);
                throw new Error(`HTTP ${response.status}: ${response.statusText} - ${errorText}`);
            }

            const result: any = await response.json();

            if (result.error) {
                console.error(`Hologres proxy error:`, result);
                throw new Error(`Hologres proxy error: ${result.error || 'Unknown error'}`);
            }

            console.log(`Request successful:`, { endpoint, method });
            return result;
        } catch (error) {
            console.error(`Hologres REST proxy request failed to ${url}:`, error);

            if (error instanceof TypeError && error.message.includes('fetch')) {
                throw new Error(`Network error: Unable to connect to Hologres proxy at ${this.config.host}. Please check the server address and ensure the proxy is running.`);
            }

            throw error;
        }
    }

    async createCollection(collectionName: string, dimension: number, description?: string): Promise<void> {
        try {
            await this.makeRequest('/collections/create', 'POST', {
                collectionName,
                dimension,
                description,
                database: this.config.database
            });
        } catch (error) {
            console.error(`Failed to create collection '${collectionName}':`, error);
            throw error;
        }
    }

    async dropCollection(collectionName: string): Promise<void> {
        try {
            await this.makeRequest('/collections/drop', 'POST', {
                collectionName,
                database: this.config.database
            });
        } catch (error) {
            console.error(`Failed to drop collection '${collectionName}':`, error);
            throw error;
        }
    }

    async hasCollection(collectionName: string): Promise<boolean> {
        try {
            const response = await this.makeRequest('/collections/has', 'POST', {
                collectionName,
                database: this.config.database
            });

            return response.data?.has || false;
        } catch (error) {
            console.error(`Failed to check collection '${collectionName}' existence:`, error);
            throw error;
        }
    }

    async insert(collectionName: string, documents: VectorDocument[]): Promise<void> {
        try {
            const data = documents.map(doc => ({
                id: doc.id,
                vector: doc.vector,
                content: doc.content,
                relativePath: doc.relativePath,
                startLine: doc.startLine,
                endLine: doc.endLine,
                fileExtension: doc.fileExtension,
                metadata: JSON.stringify(doc.metadata)
            }));

            await this.makeRequest('/entities/insert', 'POST', {
                collectionName,
                data,
                database: this.config.database
            });
        } catch (error) {
            console.error(`Failed to insert documents into collection '${collectionName}':`, error);
            throw error;
        }
    }

    async search(collectionName: string, queryVector: number[], options?: SearchOptions): Promise<VectorSearchResult[]> {
        const topK = options?.topK || 10;

        try {
            const response = await this.makeRequest('/entities/search', 'POST', {
                collectionName,
                database: this.config.database,
                vector: queryVector,
                limit: topK,
                outputFields: [
                    "content",
                    "relativePath",
                    "startLine",
                    "endLine",
                    "fileExtension",
                    "metadata"
                ]
            });

            const results: VectorSearchResult[] = (response.data || []).map((item: any) => {
                let metadata = {};
                try {
                    metadata = JSON.parse(item.metadata || '{}');
                } catch (error) {
                    console.warn(`Failed to parse metadata for item ${item.id}:`, error);
                    metadata = {};
                }

                return {
                    document: {
                        id: item.id?.toString() || '',
                        vector: queryVector,
                        content: item.content || '',
                        relativePath: item.relativePath || '',
                        startLine: item.startLine || 0,
                        endLine: item.endLine || 0,
                        fileExtension: item.fileExtension || '',
                        metadata: metadata
                    },
                    score: Math.max(0, Math.min(1, item.score || 0))
                };
            });

            const filteredResults = options?.threshold !== undefined
                ? results.filter(result => result.score >= options.threshold!)
                : results;

            const sortedResults = filteredResults.sort((a, b) => b.score - a.score);

            return sortedResults;
        } catch (error) {
            console.error(`Failed to search in collection '${collectionName}':`, error);
            throw error;
        }
    }

    async delete(collectionName: string, ids: string[]): Promise<void> {
        try {
            await this.makeRequest('/entities/delete', 'POST', {
                collectionName,
                ids,
                database: this.config.database
            });
        } catch (error) {
            console.error(`Failed to delete documents from collection '${collectionName}':`, error);
            throw error;
        }
    }

    async getCollectionStats(collectionName: string): Promise<{ entityCount: number }> {
        try {
            const response = await this.makeRequest('/collections/stats', 'POST', {
                collectionName,
                database: this.config.database
            });

            const entityCount = response.data?.entityCount || 0;
            return { entityCount };
        } catch (error) {
            console.error(`Failed to get collection stats for '${collectionName}':`, error);
            return { entityCount: 0 };
        }
    }
}

export const COLLECTION_LIMIT_MESSAGE = "[Error]: Your Hologres instance has hit its collection limit. To continue creating collections, please remove unused collections or expand your instance capacity.";
