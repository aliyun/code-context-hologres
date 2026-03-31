import { OpenAIEmbedding, OpenAIEmbeddingConfig } from '../../embedding/openai-embedding';
import OpenAI from 'openai';

// Mock OpenAI
jest.mock('openai');

describe('OpenAIEmbedding', () => {
    let mockCreate: jest.Mock;
    
    beforeEach(() => {
        jest.clearAllMocks();
        
        mockCreate = jest.fn().mockResolvedValue({
            data: [{
                embedding: Array(1536).fill(0.1),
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
        it('should initialize with config', () => {
            const config: OpenAIEmbeddingConfig = {
                model: 'text-embedding-3-small',
                apiKey: 'test-key'
            };
            
            const embedding = new OpenAIEmbedding(config);
            
            expect(embedding).toBeDefined();
            expect(embedding.getProvider()).toBe('OpenAI');
        });

        it('should accept custom baseURL', () => {
            const config: OpenAIEmbeddingConfig = {
                model: 'text-embedding-3-small',
                apiKey: 'test-key',
                baseURL: 'https://custom.api.com'
            };
            
            const embedding = new OpenAIEmbedding(config);
            
            expect(embedding).toBeDefined();
        });
    });

    describe('embed', () => {
        it('should generate embedding for text', async () => {
            const config: OpenAIEmbeddingConfig = {
                model: 'text-embedding-3-small',
                apiKey: 'test-key'
            };
            const embedding = new OpenAIEmbedding(config);
            
            const result = await embedding.embed('test text');
            
            expect(result.vector).toBeDefined();
            expect(result.vector.length).toBe(1536);
            expect(result.dimension).toBe(1536);
        });

        it('should call OpenAI API with correct parameters', async () => {
            const config: OpenAIEmbeddingConfig = {
                model: 'text-embedding-3-small',
                apiKey: 'test-key'
            };
            const embedding = new OpenAIEmbedding(config);
            
            await embedding.embed('test text');
            
            expect(mockCreate).toHaveBeenCalledWith({
                model: 'text-embedding-3-small',
                input: 'test text',
                encoding_format: 'float'
            });
        });

        it('should handle empty text by converting to space', async () => {
            const config: OpenAIEmbeddingConfig = {
                model: 'text-embedding-3-small',
                apiKey: 'test-key'
            };
            const embedding = new OpenAIEmbedding(config);
            
            await embedding.embed('');
            
            expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({
                input: ' '
            }));
        });

        it('should throw error on API failure', async () => {
            mockCreate.mockRejectedValue(new Error('API Error'));
            
            const config: OpenAIEmbeddingConfig = {
                model: 'text-embedding-3-small',
                apiKey: 'test-key'
            };
            const embedding = new OpenAIEmbedding(config);
            
            await expect(embedding.embed('test')).rejects.toThrow('Failed to generate OpenAI embedding');
        });
    });

    describe('embedBatch', () => {
        it('should generate embeddings for multiple texts', async () => {
            mockCreate.mockResolvedValue({
                data: [
                    { embedding: Array(1536).fill(0.1), index: 0 },
                    { embedding: Array(1536).fill(0.2), index: 1 }
                ]
            });
            
            const config: OpenAIEmbeddingConfig = {
                model: 'text-embedding-3-small',
                apiKey: 'test-key'
            };
            const embedding = new OpenAIEmbedding(config);
            
            const results = await embedding.embedBatch(['text 1', 'text 2']);
            
            expect(results).toHaveLength(2);
            expect(results[0].vector.length).toBe(1536);
            expect(results[1].vector.length).toBe(1536);
        });

        it('should throw error on API failure', async () => {
            mockCreate.mockRejectedValue(new Error('API Error'));
            
            const config: OpenAIEmbeddingConfig = {
                model: 'text-embedding-3-small',
                apiKey: 'test-key'
            };
            const embedding = new OpenAIEmbedding(config);
            
            await expect(embedding.embedBatch(['test'])).rejects.toThrow('Failed to generate OpenAI batch embeddings');
        });
    });

    describe('detectDimension', () => {
        it('should return known dimension for standard models', async () => {
            const config: OpenAIEmbeddingConfig = {
                model: 'text-embedding-3-small',
                apiKey: 'test-key'
            };
            const embedding = new OpenAIEmbedding(config);
            
            const dimension = await embedding.detectDimension();
            
            expect(dimension).toBe(1536);
        });

        it('should return dimension for text-embedding-3-large', async () => {
            const config: OpenAIEmbeddingConfig = {
                model: 'text-embedding-3-large',
                apiKey: 'test-key'
            };
            const embedding = new OpenAIEmbedding(config);
            
            const dimension = await embedding.detectDimension();
            
            expect(dimension).toBe(3072);
        });

        it('should detect dimension via API for custom models', async () => {
            mockCreate.mockResolvedValue({
                data: [{ embedding: Array(2048).fill(0.1), index: 0 }]
            });
            
            const config: OpenAIEmbeddingConfig = {
                model: 'custom-model',
                apiKey: 'test-key'
            };
            const embedding = new OpenAIEmbedding(config);
            
            const dimension = await embedding.detectDimension();
            
            expect(dimension).toBe(2048);
        });

        it('should throw error on API failure for custom models', async () => {
            mockCreate.mockRejectedValue(new Error('API Error'));
            
            const config: OpenAIEmbeddingConfig = {
                model: 'custom-model',
                apiKey: 'test-key'
            };
            const embedding = new OpenAIEmbedding(config);
            
            await expect(embedding.detectDimension()).rejects.toThrow('Failed to detect dimension');
        });

        it('should throw error on authentication failure', async () => {
            mockCreate.mockRejectedValue(new Error('Invalid API key'));
            
            const config: OpenAIEmbeddingConfig = {
                model: 'custom-model',
                apiKey: 'invalid-key'
            };
            const embedding = new OpenAIEmbedding(config);
            
            await expect(embedding.detectDimension()).rejects.toThrow('Failed to detect dimension');
        });
    });

    describe('getDimension', () => {
        it('should return dimension for known models', () => {
            const config: OpenAIEmbeddingConfig = {
                model: 'text-embedding-3-small',
                apiKey: 'test-key'
            };
            const embedding = new OpenAIEmbedding(config);
            
            expect(embedding.getDimension()).toBe(1536);
        });

        it('should return default dimension and warn for custom models', () => {
            const consoleSpy = jest.spyOn(console, 'warn').mockImplementation();
            
            const config: OpenAIEmbeddingConfig = {
                model: 'custom-model',
                apiKey: 'test-key'
            };
            const embedding = new OpenAIEmbedding(config);
            
            const dimension = embedding.getDimension();
            
            expect(dimension).toBe(1536); // Default
            expect(consoleSpy).toHaveBeenCalled();
            consoleSpy.mockRestore();
        });
    });

    describe('getProvider', () => {
        it('should return OpenAI', () => {
            const config: OpenAIEmbeddingConfig = {
                model: 'text-embedding-3-small',
                apiKey: 'test-key'
            };
            const embedding = new OpenAIEmbedding(config);
            
            expect(embedding.getProvider()).toBe('OpenAI');
        });
    });

    describe('setModel', () => {
        it('should update model and dimension for known model', async () => {
            const config: OpenAIEmbeddingConfig = {
                model: 'text-embedding-3-small',
                apiKey: 'test-key'
            };
            const embedding = new OpenAIEmbedding(config);
            
            await embedding.setModel('text-embedding-3-large');
            
            expect(embedding.getDimension()).toBe(3072);
        });

        it('should detect dimension for custom model', async () => {
            mockCreate.mockResolvedValue({
                data: [{ embedding: Array(2048).fill(0.1), index: 0 }]
            });
            
            const config: OpenAIEmbeddingConfig = {
                model: 'text-embedding-3-small',
                apiKey: 'test-key'
            };
            const embedding = new OpenAIEmbedding(config);
            
            await embedding.setModel('custom-model');
            
            // Should have called detectDimension
            expect(mockCreate).toHaveBeenCalled();
        });
    });

    describe('getClient', () => {
        it('should return OpenAI client instance', () => {
            const config: OpenAIEmbeddingConfig = {
                model: 'text-embedding-3-small',
                apiKey: 'test-key'
            };
            const embedding = new OpenAIEmbedding(config);
            
            const client = embedding.getClient();
            
            expect(client).toBeDefined();
        });
    });

    describe('getSupportedModels', () => {
        it('should return supported models with dimensions', () => {
            const models = OpenAIEmbedding.getSupportedModels();
            
            expect(models['text-embedding-3-small']).toBeDefined();
            expect(models['text-embedding-3-small'].dimension).toBe(1536);
            expect(models['text-embedding-3-large']).toBeDefined();
            expect(models['text-embedding-3-large'].dimension).toBe(3072);
            expect(models['text-embedding-ada-002']).toBeDefined();
            expect(models['text-embedding-ada-002'].dimension).toBe(1536);
        });
    });

    describe('text preprocessing', () => {
        it('should truncate long text', async () => {
            const config: OpenAIEmbeddingConfig = {
                model: 'text-embedding-3-small',
                apiKey: 'test-key'
            };
            const embedding = new OpenAIEmbedding(config);
            
            // Create a very long string (more than maxTokens * 4 characters)
            const longText = 'a'.repeat(100000);
            
            await embedding.embed(longText);
            
            // Should have truncated the text
            expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({
                input: expect.any(String)
            }));
            
            const calledWith = mockCreate.mock.calls[0][0];
            expect(calledWith.input.length).toBeLessThan(longText.length);
        });
    });
});
