import { GeminiEmbedding, GeminiEmbeddingConfig } from '../../embedding/gemini-embedding';

// Mock @google/genai
jest.mock('@google/genai', () => ({
    GoogleGenAI: jest.fn().mockImplementation(() => ({
        models: {
            embedContent: jest.fn().mockResolvedValue({
                embeddings: [{
                    values: Array(3072).fill(0.1)
                }]
            })
        }
    }))
}));

describe('GeminiEmbedding', () => {
    let mockEmbedContent: jest.Mock;
    
    beforeEach(() => {
        jest.clearAllMocks();
        
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { GoogleGenAI } = require('@google/genai');
        mockEmbedContent = jest.fn().mockResolvedValue({
            embeddings: [{
                values: Array(3072).fill(0.1)
            }]
        });
        GoogleGenAI.mockImplementation(() => ({
            models: {
                embedContent: mockEmbedContent
            }
        }));
    });

    describe('constructor', () => {
        it('should initialize with config', () => {
            const config: GeminiEmbeddingConfig = {
                model: 'gemini-embedding-001',
                apiKey: 'test-key'
            };
            
            const embedding = new GeminiEmbedding(config);
            
            expect(embedding).toBeDefined();
            expect(embedding.getProvider()).toBe('Gemini');
        });

        it('should set default dimension based on model', () => {
            const config: GeminiEmbeddingConfig = {
                model: 'gemini-embedding-001',
                apiKey: 'test-key'
            };
            
            const embedding = new GeminiEmbedding(config);
            
            expect(embedding.getDimension()).toBe(3072);
        });

        it('should use custom outputDimensionality if specified', () => {
            const config: GeminiEmbeddingConfig = {
                model: 'gemini-embedding-001',
                apiKey: 'test-key',
                outputDimensionality: 768
            };
            
            const embedding = new GeminiEmbedding(config);
            
            expect(embedding.getDimension()).toBe(768);
        });

        it('should accept custom baseURL', () => {
            const config: GeminiEmbeddingConfig = {
                model: 'gemini-embedding-001',
                apiKey: 'test-key',
                baseURL: 'https://custom.api.com'
            };
            
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            const { GoogleGenAI } = require('@google/genai');
            new GeminiEmbedding(config);
            
            expect(GoogleGenAI).toHaveBeenCalledWith(expect.objectContaining({
                apiKey: 'test-key',
                httpOptions: expect.objectContaining({
                    baseUrl: 'https://custom.api.com'
                })
            }));
        });

        it('should use default dimension for unknown model', () => {
            const config: GeminiEmbeddingConfig = {
                model: 'unknown-model',
                apiKey: 'test-key'
            };
            
            const embedding = new GeminiEmbedding(config);
            
            expect(embedding.getDimension()).toBe(3072);
        });
    });

    describe('embed', () => {
        it('should generate embedding for text', async () => {
            mockEmbedContent.mockResolvedValue({
                embeddings: [{
                    values: Array(3072).fill(0.1)
                }]
            });
            
            const config: GeminiEmbeddingConfig = {
                model: 'gemini-embedding-001',
                apiKey: 'test-key'
            };
            const embedding = new GeminiEmbedding(config);
            
            const result = await embedding.embed('test text');
            
            expect(result.vector).toBeDefined();
            expect(result.vector.length).toBe(3072);
            expect(result.dimension).toBe(3072);
        });

        it('should call Gemini API with correct parameters', async () => {
            const config: GeminiEmbeddingConfig = {
                model: 'gemini-embedding-001',
                apiKey: 'test-key'
            };
            const embedding = new GeminiEmbedding(config);
            
            await embedding.embed('test text');
            
            expect(mockEmbedContent).toHaveBeenCalledWith({
                model: 'gemini-embedding-001',
                contents: 'test text',
                config: {
                    outputDimensionality: 3072
                }
            });
        });

        it('should throw error on invalid response', async () => {
            mockEmbedContent.mockResolvedValue({ embeddings: null });
            
            const config: GeminiEmbeddingConfig = {
                model: 'gemini-embedding-001',
                apiKey: 'test-key'
            };
            const embedding = new GeminiEmbedding(config);
            
            await expect(embedding.embed('test')).rejects.toThrow('Gemini embedding failed');
        });

        it('should throw error on missing values', async () => {
            mockEmbedContent.mockResolvedValue({
                embeddings: [{}]
            });
            
            const config: GeminiEmbeddingConfig = {
                model: 'gemini-embedding-001',
                apiKey: 'test-key'
            };
            const embedding = new GeminiEmbedding(config);
            
            await expect(embedding.embed('test')).rejects.toThrow('Gemini API returned invalid response');
        });
    });

    describe('embedBatch', () => {
        it('should generate embeddings for multiple texts', async () => {
            mockEmbedContent.mockResolvedValue({
                embeddings: [
                    { values: Array(3072).fill(0.1) },
                    { values: Array(3072).fill(0.2) }
                ]
            });
            
            const config: GeminiEmbeddingConfig = {
                model: 'gemini-embedding-001',
                apiKey: 'test-key'
            };
            const embedding = new GeminiEmbedding(config);
            
            const results = await embedding.embedBatch(['text 1', 'text 2']);
            
            expect(results).toHaveLength(2);
            expect(results[0].vector.length).toBe(3072);
            expect(results[1].vector.length).toBe(3072);
        });

        it('should throw error on invalid response', async () => {
            mockEmbedContent.mockResolvedValue({ embeddings: null });
            
            const config: GeminiEmbeddingConfig = {
                model: 'gemini-embedding-001',
                apiKey: 'test-key'
            };
            const embedding = new GeminiEmbedding(config);
            
            await expect(embedding.embedBatch(['test'])).rejects.toThrow('Gemini batch embedding failed');
        });

        it('should throw error on missing values in batch', async () => {
            mockEmbedContent.mockResolvedValue({
                embeddings: [
                    { values: Array(3072).fill(0.1) },
                    { /* missing values */ }
                ]
            });
            
            const config: GeminiEmbeddingConfig = {
                model: 'gemini-embedding-001',
                apiKey: 'test-key'
            };
            const embedding = new GeminiEmbedding(config);
            
            await expect(embedding.embedBatch(['text 1', 'text 2'])).rejects.toThrow('Gemini API returned invalid embedding data');
        });
    });

    describe('detectDimension', () => {
        it('should return configured dimension', async () => {
            const config: GeminiEmbeddingConfig = {
                model: 'gemini-embedding-001',
                apiKey: 'test-key'
            };
            const embedding = new GeminiEmbedding(config);
            
            const dimension = await embedding.detectDimension();
            
            expect(dimension).toBe(3072);
        });
    });

    describe('getDimension', () => {
        it('should return dimension', () => {
            const config: GeminiEmbeddingConfig = {
                model: 'gemini-embedding-001',
                apiKey: 'test-key'
            };
            const embedding = new GeminiEmbedding(config);
            
            expect(embedding.getDimension()).toBe(3072);
        });
    });

    describe('getProvider', () => {
        it('should return Gemini', () => {
            const config: GeminiEmbeddingConfig = {
                model: 'gemini-embedding-001',
                apiKey: 'test-key'
            };
            const embedding = new GeminiEmbedding(config);
            
            expect(embedding.getProvider()).toBe('Gemini');
        });
    });

    describe('setModel', () => {
        it('should update model and dimension', () => {
            const config: GeminiEmbeddingConfig = {
                model: 'gemini-embedding-001',
                apiKey: 'test-key'
            };
            const embedding = new GeminiEmbedding(config);
            
            // Since gemini-embedding-001 is the only supported model
            embedding.setModel('gemini-embedding-001');
            
            expect(embedding.getDimension()).toBe(3072);
        });

        it('should use default dimension for unknown model', () => {
            const config: GeminiEmbeddingConfig = {
                model: 'gemini-embedding-001',
                apiKey: 'test-key'
            };
            const embedding = new GeminiEmbedding(config);
            
            embedding.setModel('unknown-model');
            
            expect(embedding.getDimension()).toBe(3072);
        });
    });

    describe('setOutputDimensionality', () => {
        it('should update output dimensionality', async () => {
            const config: GeminiEmbeddingConfig = {
                model: 'gemini-embedding-001',
                apiKey: 'test-key'
            };
            const embedding = new GeminiEmbedding(config);
            
            embedding.setOutputDimensionality(768);
            
            expect(embedding.getDimension()).toBe(768);
            
            await embedding.embed('test');
            
            expect(mockEmbedContent).toHaveBeenCalledWith(expect.objectContaining({
                config: {
                    outputDimensionality: 768
                }
            }));
        });
    });

    describe('getClient', () => {
        it('should return GoogleGenAI client instance', () => {
            const config: GeminiEmbeddingConfig = {
                model: 'gemini-embedding-001',
                apiKey: 'test-key'
            };
            const embedding = new GeminiEmbedding(config);
            
            const client = embedding.getClient();
            
            expect(client).toBeDefined();
        });
    });

    describe('getSupportedModels', () => {
        it('should return supported models', () => {
            const models = GeminiEmbedding.getSupportedModels();
            
            expect(models['gemini-embedding-001']).toBeDefined();
            expect(models['gemini-embedding-001'].dimension).toBe(3072);
            expect(models['gemini-embedding-001'].supportedDimensions).toEqual([3072, 1536, 768, 256]);
        });
    });

    describe('getSupportedDimensions', () => {
        it('should return supported dimensions for current model', () => {
            const config: GeminiEmbeddingConfig = {
                model: 'gemini-embedding-001',
                apiKey: 'test-key'
            };
            const embedding = new GeminiEmbedding(config);
            
            const dimensions = embedding.getSupportedDimensions();
            
            expect(dimensions).toEqual([3072, 1536, 768, 256]);
        });

        it('should return current dimension for unknown model', () => {
            const config: GeminiEmbeddingConfig = {
                model: 'unknown-model',
                apiKey: 'test-key'
            };
            const embedding = new GeminiEmbedding(config);
            
            const dimensions = embedding.getSupportedDimensions();
            
            expect(dimensions).toEqual([3072]);
        });
    });

    describe('isDimensionSupported', () => {
        it('should return true for supported dimension', () => {
            const config: GeminiEmbeddingConfig = {
                model: 'gemini-embedding-001',
                apiKey: 'test-key'
            };
            const embedding = new GeminiEmbedding(config);
            
            expect(embedding.isDimensionSupported(768)).toBe(true);
            expect(embedding.isDimensionSupported(1536)).toBe(true);
        });

        it('should return false for unsupported dimension', () => {
            const config: GeminiEmbeddingConfig = {
                model: 'gemini-embedding-001',
                apiKey: 'test-key'
            };
            const embedding = new GeminiEmbedding(config);
            
            expect(embedding.isDimensionSupported(512)).toBe(false);
            expect(embedding.isDimensionSupported(2048)).toBe(false);
        });
    });
});
