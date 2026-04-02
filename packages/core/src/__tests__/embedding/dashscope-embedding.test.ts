import { DashScopeEmbedding, DashScopeEmbeddingConfig, DASHSCOPE_DEFAULT_BASE_URL } from '../../embedding/dashscope-embedding';
import OpenAI from 'openai';

// Mock OpenAI (used internally by DashScopeEmbedding via OpenAIEmbedding)
jest.mock('openai');

describe('DashScopeEmbedding', () => {
    let mockCreate: jest.Mock;

    beforeEach(() => {
        jest.clearAllMocks();

        mockCreate = jest.fn().mockResolvedValue({
            data: [{
                embedding: Array(1024).fill(0.1),
                index: 0
            }]
        });

        (OpenAI as jest.MockedClass<typeof OpenAI>).mockImplementation(() => ({
            embeddings: {
                create: mockCreate
            }
        } as any));
    });

    describe('constructor', () => {
        it('should initialize with default base URL and v4 model', () => {
            const config: DashScopeEmbeddingConfig = {
                model: 'text-embedding-v4',
                apiKey: 'sk-test-key'
            };

            const embedding = new DashScopeEmbedding(config);

            expect(embedding).toBeDefined();
            expect(embedding.getProvider()).toBe('DashScope');
            expect(embedding.getDimension()).toBe(1024);
        });

        it('should accept custom baseURL', () => {
            const config: DashScopeEmbeddingConfig = {
                model: 'text-embedding-v4',
                apiKey: 'sk-test-key',
                baseURL: 'https://custom.dashscope.endpoint/v1'
            };

            const embedding = new DashScopeEmbedding(config);

            expect(embedding).toBeDefined();
            expect(embedding.getConfig().baseURL).toBe('https://custom.dashscope.endpoint/v1');
        });

        it('should accept custom dimension override', () => {
            const config: DashScopeEmbeddingConfig = {
                model: 'text-embedding-v3',
                apiKey: 'sk-test-key',
                dimension: 768
            };

            const embedding = new DashScopeEmbedding(config);

            expect(embedding.getDimension()).toBe(768);
        });

        it('should set dimension for text-embedding-v2', () => {
            const config: DashScopeEmbeddingConfig = {
                model: 'text-embedding-v2',
                apiKey: 'sk-test-key'
            };

            const embedding = new DashScopeEmbedding(config);

            expect(embedding.getDimension()).toBe(1536);
        });

        it('should set dimension for text-embedding-v1', () => {
            const config: DashScopeEmbeddingConfig = {
                model: 'text-embedding-v1',
                apiKey: 'sk-test-key'
            };

            const embedding = new DashScopeEmbedding(config);

            expect(embedding.getDimension()).toBe(1536);
        });

        it('should use safe default for unknown model', () => {
            const config: DashScopeEmbeddingConfig = {
                model: 'custom-model',
                apiKey: 'sk-test-key'
            };

            const embedding = new DashScopeEmbedding(config);

            expect(embedding.getDimension()).toBe(1024);
        });
    });

    describe('embed', () => {
        it('should generate embedding for text', async () => {
            const config: DashScopeEmbeddingConfig = {
                model: 'text-embedding-v4',
                apiKey: 'sk-test-key'
            };
            const embedding = new DashScopeEmbedding(config);

            const result = await embedding.embed('test text');

            expect(result.vector).toBeDefined();
            expect(result.vector.length).toBe(1024);
            expect(result.dimension).toBe(1024);
        });

        it('should call API with correct parameters', async () => {
            const config: DashScopeEmbeddingConfig = {
                model: 'text-embedding-v4',
                apiKey: 'sk-test-key'
            };
            const embedding = new DashScopeEmbedding(config);

            await embedding.embed('test text');

            // At least one call should contain the actual embedding request
            const lastCall = mockCreate.mock.calls[mockCreate.mock.calls.length - 1];
            expect(lastCall[0].model).toBe('text-embedding-v4');
            expect(lastCall[0].input).toBe('test text');
        });

        it('should update dimension from actual response', async () => {
            mockCreate.mockResolvedValue({
                data: [{
                    embedding: Array(768).fill(0.1),
                    index: 0
                }]
            });

            const config: DashScopeEmbeddingConfig = {
                model: 'text-embedding-v4',
                apiKey: 'sk-test-key'
            };
            const embedding = new DashScopeEmbedding(config);

            await embedding.embed('test text');

            expect(embedding.getDimension()).toBe(768);
        });
    });

    describe('embedBatch', () => {
        it('should handle empty array', async () => {
            const config: DashScopeEmbeddingConfig = {
                model: 'text-embedding-v4',
                apiKey: 'sk-test-key'
            };
            const embedding = new DashScopeEmbedding(config);

            const results = await embedding.embedBatch([]);

            expect(results).toHaveLength(0);
        });

        it('should handle batch within v4 limit', async () => {
            mockCreate.mockResolvedValue({
                data: Array(5).fill(null).map((_, i) => ({
                    embedding: Array(1024).fill(0.1),
                    index: i
                }))
            });

            const config: DashScopeEmbeddingConfig = {
                model: 'text-embedding-v4',
                apiKey: 'sk-test-key'
            };
            const embedding = new DashScopeEmbedding(config);

            const texts = Array(5).fill('test text');
            const results = await embedding.embedBatch(texts);

            expect(results).toHaveLength(5);
        });

        it('should chunk batches exceeding v4 batch size of 10', async () => {
            // The super.embedBatch will call detectDimension first (returns 1 embedding),
            // then the actual batch call (returns N embeddings).
            // For DashScopeEmbedding with 15 items and v4 (batchSize=10):
            // - First chunk of 10: detectDimension(1) + batch(10)
            // - Second chunk of 5: detectDimension(1) + batch(5)
            mockCreate
                // First detectDimension call
                .mockResolvedValueOnce({
                    data: [{ embedding: Array(1024).fill(0.1), index: 0 }]
                })
                // First batch of 10
                .mockResolvedValueOnce({
                    data: Array(10).fill(null).map((_, i) => ({
                        embedding: Array(1024).fill(0.1),
                        index: i
                    }))
                })
                // Second detectDimension call
                .mockResolvedValueOnce({
                    data: [{ embedding: Array(1024).fill(0.1), index: 0 }]
                })
                // Second batch of 5
                .mockResolvedValueOnce({
                    data: Array(5).fill(null).map((_, i) => ({
                        embedding: Array(1024).fill(0.2),
                        index: i
                    }))
                });

            const config: DashScopeEmbeddingConfig = {
                model: 'text-embedding-v4',
                apiKey: 'sk-test-key'
            };
            const embedding = new DashScopeEmbedding(config);

            const texts = Array(15).fill('test text');
            const results = await embedding.embedBatch(texts);

            expect(results).toHaveLength(15);
            expect(mockCreate.mock.calls.length).toBeGreaterThanOrEqual(2);
        });

        it('should update dimension from batch results', async () => {
            mockCreate.mockResolvedValue({
                data: Array(3).fill(null).map((_, i) => ({
                    embedding: Array(512).fill(0.1),
                    index: i
                }))
            });

            const config: DashScopeEmbeddingConfig = {
                model: 'text-embedding-v4',
                apiKey: 'sk-test-key'
            };
            const embedding = new DashScopeEmbedding(config);

            await embedding.embedBatch(['a', 'b', 'c']);

            expect(embedding.getDimension()).toBe(512);
        });
    });

    describe('getProvider', () => {
        it('should return DashScope', () => {
            const config: DashScopeEmbeddingConfig = {
                model: 'text-embedding-v4',
                apiKey: 'sk-test-key'
            };
            const embedding = new DashScopeEmbedding(config);

            expect(embedding.getProvider()).toBe('DashScope');
        });
    });

    describe('getSupportedModels', () => {
        it('should return all DashScope models with correct info', () => {
            const models = DashScopeEmbedding.getSupportedModels();

            expect(models['text-embedding-v4']).toBeDefined();
            expect(models['text-embedding-v4'].dimension).toBe(1024);
            expect(models['text-embedding-v4'].batchSize).toBe(10);

            expect(models['text-embedding-v3']).toBeDefined();
            expect(models['text-embedding-v3'].dimension).toBe(1024);

            expect(models['text-embedding-v2']).toBeDefined();
            expect(models['text-embedding-v2'].dimension).toBe(1536);

            expect(models['text-embedding-v1']).toBeDefined();
            expect(models['text-embedding-v1'].dimension).toBe(1536);
        });
    });

    describe('getConfig', () => {
        it('should return a copy of the config', () => {
            const config: DashScopeEmbeddingConfig = {
                model: 'text-embedding-v4',
                apiKey: 'sk-test-key'
            };
            const embedding = new DashScopeEmbedding(config);

            const returnedConfig = embedding.getConfig();

            expect(returnedConfig.model).toBe('text-embedding-v4');
            expect(returnedConfig.apiKey).toBe('sk-test-key');
            expect(returnedConfig).not.toBe((embedding as any).dashscopeConfig);
        });
    });

    describe('setModel', () => {
        it('should update dimension for known model', async () => {
            const config: DashScopeEmbeddingConfig = {
                model: 'text-embedding-v4',
                apiKey: 'sk-test-key'
            };
            const embedding = new DashScopeEmbedding(config);

            await embedding.setModel('text-embedding-v2');

            expect(embedding.getDimension()).toBe(1536);
        });
    });

    describe('DASHSCOPE_DEFAULT_BASE_URL', () => {
        it('should be the DashScope compatible-mode endpoint', () => {
            expect(DASHSCOPE_DEFAULT_BASE_URL).toBe('https://dashscope.aliyuncs.com/compatible-mode/v1');
        });
    });

    // ─────────────────────────────────────────────────────────────────────────
    // Additional Edge Cases
    // ─────────────────────────────────────────────────────────────────────────

    describe('embedBatch boundary chunking', () => {
        it('should handle exactly 10 items (v4 boundary, no chunking needed)', async () => {
            // super.embedBatch calls detectDimension (1 mock) then batch (1 mock)
            mockCreate
                .mockResolvedValueOnce({
                    data: [{ embedding: Array(1024).fill(0.1), index: 0 }]
                })
                .mockResolvedValueOnce({
                    data: Array(10).fill(null).map((_, i) => ({
                        embedding: Array(1024).fill(0.1),
                        index: i
                    }))
                });

            const config: DashScopeEmbeddingConfig = {
                model: 'text-embedding-v4',
                apiKey: 'sk-test-key'
            };
            const embedding = new DashScopeEmbedding(config);

            const texts = Array(10).fill('boundary test');
            const results = await embedding.embedBatch(texts);

            expect(results).toHaveLength(10);
            results.forEach((r) => {
                expect(r.vector.length).toBe(1024);
            });
        });

        it('should handle exactly 20 items (v4, should chunk into 2 batches)', async () => {
            // Chunk 1 (10 items): detectDimension + batch
            // Chunk 2 (10 items): detectDimension + batch
            mockCreate
                .mockResolvedValueOnce({
                    data: [{ embedding: Array(1024).fill(0.1), index: 0 }]
                })
                .mockResolvedValueOnce({
                    data: Array(10).fill(null).map((_, i) => ({
                        embedding: Array(1024).fill(0.1),
                        index: i
                    }))
                })
                .mockResolvedValueOnce({
                    data: [{ embedding: Array(1024).fill(0.1), index: 0 }]
                })
                .mockResolvedValueOnce({
                    data: Array(10).fill(null).map((_, i) => ({
                        embedding: Array(1024).fill(0.2),
                        index: i
                    }))
                });

            const config: DashScopeEmbeddingConfig = {
                model: 'text-embedding-v4',
                apiKey: 'sk-test-key'
            };
            const embedding = new DashScopeEmbedding(config);

            const texts = Array(20).fill('chunking test');
            const results = await embedding.embedBatch(texts);

            expect(results).toHaveLength(20);
        });

        it('should use batch size 25 for non-v4 models', async () => {
            // v2 model with 15 items (≤ 25, no chunking)
            // super.embedBatch calls detectDimension + batch
            mockCreate
                .mockResolvedValueOnce({
                    data: [{ embedding: Array(1536).fill(0.1), index: 0 }]
                })
                .mockResolvedValueOnce({
                    data: Array(15).fill(null).map((_, i) => ({
                        embedding: Array(1536).fill(0.1),
                        index: i
                    }))
                });

            const config: DashScopeEmbeddingConfig = {
                model: 'text-embedding-v2',
                apiKey: 'sk-test-key'
            };
            const embedding = new DashScopeEmbedding(config);

            const texts = Array(15).fill('v2 test');
            const results = await embedding.embedBatch(texts);

            expect(results).toHaveLength(15);
        });

        it('should chunk v3 model batches exceeding 25', async () => {
            // v3 with 30 items: 25 + 5
            // Chunk 1 (25 items): detectDimension + batch
            // Chunk 2 (5 items): detectDimension + batch
            mockCreate
                .mockResolvedValueOnce({
                    data: [{ embedding: Array(1024).fill(0.1), index: 0 }]
                })
                .mockResolvedValueOnce({
                    data: Array(25).fill(null).map((_, i) => ({
                        embedding: Array(1024).fill(0.1),
                        index: i
                    }))
                })
                .mockResolvedValueOnce({
                    data: [{ embedding: Array(1024).fill(0.1), index: 0 }]
                })
                .mockResolvedValueOnce({
                    data: Array(5).fill(null).map((_, i) => ({
                        embedding: Array(1024).fill(0.2),
                        index: i
                    }))
                });

            const config: DashScopeEmbeddingConfig = {
                model: 'text-embedding-v3',
                apiKey: 'sk-test-key'
            };
            const embedding = new DashScopeEmbedding(config);

            const texts = Array(30).fill('v3 chunking test');
            const results = await embedding.embedBatch(texts);

            expect(results).toHaveLength(30);
        });
    });

    describe('setModel edge cases', () => {
        it('should fall back gracefully for unknown model', async () => {
            const config: DashScopeEmbeddingConfig = {
                model: 'text-embedding-v4',
                apiKey: 'sk-test-key'
            };
            const embedding = new DashScopeEmbedding(config);

            // Switch to an unknown model
            await embedding.setModel('unknown-future-model');

            // Provider should still be DashScope
            expect(embedding.getProvider()).toBe('DashScope');
            // Dimension should remain the previously set value (not crash)
            expect(embedding.getDimension()).toBeGreaterThan(0);
        });
    });

    describe('embed error handling', () => {
        it('should propagate API errors from embed', async () => {
            mockCreate.mockRejectedValue(new Error('DashScope API error: rate limit exceeded'));

            const config: DashScopeEmbeddingConfig = {
                model: 'text-embedding-v4',
                apiKey: 'sk-test-key'
            };
            const embedding = new DashScopeEmbedding(config);

            await expect(embedding.embed('test')).rejects.toThrow('DashScope API error');
        });

        it('should propagate API errors from embedBatch', async () => {
            mockCreate.mockRejectedValue(new Error('DashScope API error: invalid api key'));

            const config: DashScopeEmbeddingConfig = {
                model: 'text-embedding-v4',
                apiKey: 'sk-test-key'
            };
            const embedding = new DashScopeEmbedding(config);

            await expect(embedding.embedBatch(['test'])).rejects.toThrow('DashScope API error');
        });
    });

    describe('getConfig immutability', () => {
        it('should not reflect external mutations to returned config', () => {
            const config: DashScopeEmbeddingConfig = {
                model: 'text-embedding-v4',
                apiKey: 'sk-test-key'
            };
            const embedding = new DashScopeEmbedding(config);

            const returnedConfig = embedding.getConfig();
            returnedConfig.model = 'mutated-model';

            // Original config should be unchanged
            expect(embedding.getConfig().model).toBe('text-embedding-v4');
        });
    });
});
