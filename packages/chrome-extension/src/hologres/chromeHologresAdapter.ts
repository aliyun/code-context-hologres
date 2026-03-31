// Import core types and implementation
import { HologresConfigManager } from '../config/hologresConfig';

// Import types from the proxy stub for Chrome extension environment
import { SearchOptions } from '../stubs/hologres-proxy-stub';
import { HologresProxyDatabase } from '../stubs/hologres-proxy-stub';

export interface CodeChunk {
    id: string;
    content: string;
    relativePath: string;
    startLine: number;
    endLine: number;
    fileExtension: string;
    metadata: string;
    vector?: number[];
}

export interface SearchResult {
    id: string;
    content: string;
    relativePath: string;
    startLine: number;
    endLine: number;
    fileExtension: string;
    metadata: string;
    score: number;
}

/**
 * Chrome Extension adapter for Hologres Vector Database
 * This class wraps the HologresProxyDatabase to provide
 * Chrome extension specific functionality
 */
export class ChromeHologresAdapter {
    private hologresDb: HologresProxyDatabase | null = null;
    private collectionName: string;

    constructor(collectionName: string = 'chrome_code_chunks') {
        this.collectionName = collectionName;
    }

    /**
     * Initialize connection to Hologres
     */
    async initialize(): Promise<void> {
        const config = await HologresConfigManager.getHologresConfig();
        if (!config || !HologresConfigManager.validateHologresConfig(config)) {
            throw new Error('Invalid or missing Hologres configuration');
        }

        const proxyConfig = {
            host: config.host,
            port: config.port,
            database: config.database,
            user: config.user,
            password: config.password,
            proxyEndpoint: config.proxyEndpoint
        };

        this.hologresDb = new HologresProxyDatabase(proxyConfig);
        console.log('Chrome Hologres adapter initialized with proxy:', config.proxyEndpoint || config.host);
    }

    /**
     * Create collection for the repository
     */
    async createCollection(dimension: number = 1536): Promise<void> {
        if (!this.hologresDb) {
            throw new Error('Hologres not initialized');
        }

        try {
            await this.hologresDb.createCollection(this.collectionName, dimension, 'Chrome extension code chunks');
            console.log(`Collection '${this.collectionName}' created successfully`);
        } catch (error) {
            console.error('Failed to create collection:', error);
            throw error;
        }
    }

    /**
     * Check if collection exists
     */
    async collectionExists(): Promise<boolean> {
        if (!this.hologresDb) {
            return false;
        }

        try {
            return await this.hologresDb.hasCollection(this.collectionName);
        } catch (error) {
            console.error('Error checking collection existence:', error);
            return false;
        }
    }

    /**
     * Insert code chunks into Hologres
     */
    async insertChunks(chunks: CodeChunk[]): Promise<void> {
        if (!this.hologresDb) {
            throw new Error('Hologres not initialized');
        }

        if (chunks.length === 0) {
            return;
        }

        const documents = chunks.map(chunk => ({
            id: chunk.id,
            vector: chunk.vector || [],
            content: chunk.content,
            relativePath: chunk.relativePath,
            startLine: chunk.startLine,
            endLine: chunk.endLine,
            fileExtension: chunk.fileExtension,
            metadata: JSON.parse(chunk.metadata || '{}')
        }));

        try {
            await this.hologresDb.insert(this.collectionName, documents);
            console.log(`Inserted ${documents.length} chunks into Hologres`);
        } catch (error) {
            console.error('Failed to insert chunks:', error);
            throw error;
        }
    }

    /**
     * Search for similar code chunks
     */
    async searchSimilar(queryVector: number[], limit: number = 10, threshold: number = 0.3): Promise<SearchResult[]> {
        if (!this.hologresDb) {
            throw new Error('Hologres not initialized');
        }

        try {
            const searchOptions: SearchOptions = {
                topK: limit,
                threshold
            };

            const results = await this.hologresDb.search(this.collectionName, queryVector, searchOptions);

            const searchResults = results.map(result => ({
                id: result.document.id,
                content: result.document.content,
                relativePath: result.document.relativePath,
                startLine: result.document.startLine,
                endLine: result.document.endLine,
                fileExtension: result.document.fileExtension,
                metadata: JSON.stringify(result.document.metadata),
                score: result.score
            }));

            searchResults.sort((a, b) => b.score - a.score);

            console.log(`Found ${searchResults.length} results with similarity scores:`,
                searchResults.slice(0, 5).map(r => ({
                    path: r.relativePath.split('/').pop(),
                    score: r.score.toFixed(4),
                    lines: `${r.startLine}-${r.endLine}`
                })));

            return searchResults;
        } catch (error) {
            console.error('Search failed:', error);
            throw error;
        }
    }

    /**
     * Clear all data in the collection
     */
    async clearCollection(): Promise<void> {
        if (!this.hologresDb) {
            throw new Error('Hologres not initialized');
        }

        try {
            await this.hologresDb.dropCollection(this.collectionName);
            console.log(`Collection '${this.collectionName}' cleared successfully`);
        } catch (error) {
            console.error('Failed to clear collection:', error);
            throw error;
        }
    }

    /**
     * Get collection statistics
     */
    async getCollectionStats(): Promise<{ totalEntities: number } | null> {
        if (!this.hologresDb) {
            return null;
        }

        try {
            const stats = await this.hologresDb.getCollectionStats(this.collectionName);
            return {
                totalEntities: stats.entityCount || 0
            };
        } catch (error) {
            console.error('Failed to get collection stats:', error);
            return null;
        }
    }

    /**
     * Test connection to Hologres
     */
    async testConnection(): Promise<boolean> {
        try {
            const config = await HologresConfigManager.getHologresConfig();
            if (!config) {
                throw new Error('No Hologres configuration found');
            }

            if (!HologresConfigManager.validateHologresConfig(config)) {
                throw new Error('Invalid Hologres configuration');
            }

            console.log('Testing connection with config:', {
                host: config.host,
                port: config.port,
                database: config.database,
                hasUser: !!config.user,
                proxyEndpoint: config.proxyEndpoint
            });

            const proxyConfig = {
                host: config.host,
                port: config.port,
                database: config.database,
                user: config.user,
                password: config.password,
                proxyEndpoint: config.proxyEndpoint
            };

            const testDb = new HologresProxyDatabase(proxyConfig);

            try {
                await testDb.hasCollection('_test_connection_');
                console.log('Hologres connection test successful');
                return true;
            } catch (error) {
                console.error('Hologres connection test failed:', error);
                throw error;
            }
        } catch (error) {
            console.error('Connection test failed:', error);
            throw error;
        }
    }
}
