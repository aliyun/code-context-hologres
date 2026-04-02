import { OpenAIEmbedding, OpenAIEmbeddingConfig } from './openai-embedding';
import { EmbeddingVector } from './base-embedding';

export const DASHSCOPE_DEFAULT_BASE_URL = 'https://dashscope.aliyuncs.com/compatible-mode/v1';

export interface DashScopeEmbeddingConfig {
    model: string;
    apiKey: string;
    baseURL?: string;
    dimension?: number;
}

/**
 * DashScope (阿里云百炼) embedding provider.
 *
 * Wraps OpenAIEmbedding internally because DashScope's embedding API
 * is OpenAI-compatible. Adds DashScope-specific defaults, model list,
 * and batch-size chunking (text-embedding-v4 has a max batch size of 10).
 */
export class DashScopeEmbedding extends OpenAIEmbedding {
    private dashscopeConfig: DashScopeEmbeddingConfig;
    private dashscopeDimension: number;
    protected maxTokens: number = 8192;

    // text-embedding-v4 has a maximum batch size of 10
    private static readonly V4_BATCH_SIZE = 10;

    constructor(config: DashScopeEmbeddingConfig) {
        const openaiConfig: OpenAIEmbeddingConfig = {
            apiKey: config.apiKey,
            model: config.model,
            baseURL: config.baseURL || DASHSCOPE_DEFAULT_BASE_URL,
        };
        super(openaiConfig);

        this.dashscopeConfig = config;

        // Set dimension based on known models or config override
        const supportedModels = DashScopeEmbedding.getSupportedModels();
        const modelInfo = supportedModels[config.model];
        if (config.dimension) {
            this.dashscopeDimension = config.dimension;
        } else if (modelInfo) {
            this.dashscopeDimension = modelInfo.dimension;
        } else {
            this.dashscopeDimension = 1024; // Safe default for DashScope models
        }
    }

    async embed(text: string): Promise<EmbeddingVector> {
        const result = await super.embed(text);
        // Update dimension from actual response
        this.dashscopeDimension = result.dimension;
        return result;
    }

    async embedBatch(texts: string[]): Promise<EmbeddingVector[]> {
        if (texts.length === 0) {
            return [];
        }

        const model = this.dashscopeConfig.model || 'text-embedding-v4';
        const batchSize = this.getBatchSizeForModel(model);

        // If within batch limit, delegate directly
        if (texts.length <= batchSize) {
            const results = await super.embedBatch(texts);
            if (results.length > 0) {
                this.dashscopeDimension = results[0].dimension;
            }
            return results;
        }

        // Chunk into batches respecting the model's batch size limit
        const allResults: EmbeddingVector[] = [];
        for (let i = 0; i < texts.length; i += batchSize) {
            const chunk = texts.slice(i, i + batchSize);
            const chunkResults = await super.embedBatch(chunk);
            allResults.push(...chunkResults);
        }

        if (allResults.length > 0) {
            this.dashscopeDimension = allResults[0].dimension;
        }

        return allResults;
    }

    getDimension(): number {
        return this.dashscopeDimension;
    }

    getProvider(): string {
        return 'DashScope';
    }

    /**
     * Set model and update dimension
     */
    async setModel(model: string): Promise<void> {
        this.dashscopeConfig.model = model;
        await super.setModel(model);

        const supportedModels = DashScopeEmbedding.getSupportedModels();
        if (supportedModels[model]) {
            this.dashscopeDimension = supportedModels[model].dimension;
        }
    }

    /**
     * Get the maximum batch size for a given model
     */
    private getBatchSizeForModel(model: string): number {
        // text-embedding-v4 has a strict batch size limit of 10
        if (model === 'text-embedding-v4') {
            return DashScopeEmbedding.V4_BATCH_SIZE;
        }
        // Other DashScope models support larger batches (up to 25)
        return 25;
    }

    /**
     * Get the DashScope-specific config
     */
    getConfig(): DashScopeEmbeddingConfig {
        return { ...this.dashscopeConfig };
    }

    /**
     * Get list of supported DashScope embedding models
     */
    static getSupportedModels(): Record<string, { dimension: number; description: string; batchSize?: number }> {
        return {
            'text-embedding-v4': {
                dimension: 1024,
                description: 'Latest DashScope embedding model (recommended)',
                batchSize: 10,
            },
            'text-embedding-v3': {
                dimension: 1024,
                description: 'Supports multiple dimensions (1024/768/512)',
            },
            'text-embedding-v2': {
                dimension: 1536,
                description: 'Legacy model',
            },
            'text-embedding-v1': {
                dimension: 1536,
                description: 'Legacy model',
            },
        };
    }
}
