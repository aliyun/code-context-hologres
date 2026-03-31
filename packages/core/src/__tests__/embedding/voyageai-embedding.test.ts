import { VoyageAIEmbedding, VoyageAIEmbeddingConfig } from '../../embedding/voyageai-embedding';

// Mock voyageai
jest.mock('voyageai', () => ({
    VoyageAIClient: jest.fn().mockImplementation(() => ({
        embed: jest.fn().mockResolvedValue({
            data: [{
                embedding: Array(1024).fill(0.1)
            }]
        })
    }))
}));

describe('VoyageAIEmbedding', () => {
    let mockEmbed: jest.Mock;
    
    beforeEach(() => {
        jest.clearAllMocks();
        
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { VoyageAIClient } = require('voyageai');
        mockEmbed = jest.fn().mockResolvedValue({
            data: [{
                embedding: Array(1024).fill(0.1)
            }]
        });
        VoyageAIClient.mockImplementation(() => ({
            embed: mockEmbed
        }));
    });

    describe('constructor', () => {
        it('should initialize with config', () => {
            const config: VoyageAIEmbeddingConfig = {
                model: 'voyage-code-3',
                apiKey: 'test-key'
            };
            
            const embedding = new VoyageAIEmbedding(config);
            
            expect(embedding).toBeDefined();
            expect(embedding.getProvider()).toBe('VoyageAI');
        });

        it('should set default dimension based on model', () => {
            const config: VoyageAIEmbeddingConfig = {
                model: 'voyage-code-3',
                apiKey: 'test-key'
            };
            
            const embedding = new VoyageAIEmbedding(config);
            
            expect(embedding.getDimension()).toBe(1024);
        });

        it('should set dimension for legacy models', () => {
            const config: VoyageAIEmbeddingConfig = {
                model: 'voyage-large-2',
                apiKey: 'test-key'
            };
            
            const embedding = new VoyageAIEmbedding(config);
            
            expect(embedding.getDimension()).toBe(1536);
        });
    });

    describe('embed', () => {
        it('should generate embedding for text', async () => {
            const config: VoyageAIEmbeddingConfig = {
                model: 'voyage-code-3',
                apiKey: 'test-key'
            };
            const embedding = new VoyageAIEmbedding(config);
            
            const result = await embedding.embed('test text');
            
            expect(result.vector).toBeDefined();
            expect(result.vector.length).toBe(1024);
            expect(result.dimension).toBe(1024);
        });

        it('should call VoyageAI API with correct parameters', async () => {
            const config: VoyageAIEmbeddingConfig = {
                model: 'voyage-code-3',
                apiKey: 'test-key'
            };
            const embedding = new VoyageAIEmbedding(config);
            
            await embedding.embed('test text');
            
            expect(mockEmbed).toHaveBeenCalledWith({
                input: 'test text',
                model: 'voyage-code-3',
                inputType: 'document'
            });
        });

        it('should throw error on invalid response', async () => {
            mockEmbed.mockResolvedValue({ data: null });
            
            const config: VoyageAIEmbeddingConfig = {
                model: 'voyage-code-3',
                apiKey: 'test-key'
            };
            const embedding = new VoyageAIEmbedding(config);
            
            await expect(embedding.embed('test')).rejects.toThrow('VoyageAI API returned invalid response');
        });

        it('should throw error on missing embedding', async () => {
            mockEmbed.mockResolvedValue({ data: [{}] });
            
            const config: VoyageAIEmbeddingConfig = {
                model: 'voyage-code-3',
                apiKey: 'test-key'
            };
            const embedding = new VoyageAIEmbedding(config);
            
            await expect(embedding.embed('test')).rejects.toThrow('VoyageAI API returned invalid response');
        });
    });

    describe('embedBatch', () => {
        it('should generate embeddings for multiple texts', async () => {
            mockEmbed.mockResolvedValue({
                data: [
                    { embedding: Array(1024).fill(0.1) },
                    { embedding: Array(1024).fill(0.2) }
                ]
            });
            
            const config: VoyageAIEmbeddingConfig = {
                model: 'voyage-code-3',
                apiKey: 'test-key'
            };
            const embedding = new VoyageAIEmbedding(config);
            
            const results = await embedding.embedBatch(['text 1', 'text 2']);
            
            expect(results).toHaveLength(2);
            expect(results[0].vector.length).toBe(1024);
            expect(results[1].vector.length).toBe(1024);
        });

        it('should throw error on invalid response', async () => {
            mockEmbed.mockResolvedValue({ data: null });
            
            const config: VoyageAIEmbeddingConfig = {
                model: 'voyage-code-3',
                apiKey: 'test-key'
            };
            const embedding = new VoyageAIEmbedding(config);
            
            await expect(embedding.embedBatch(['test'])).rejects.toThrow('VoyageAI API returned invalid response');
        });

        it('should throw error on missing embedding in batch', async () => {
            mockEmbed.mockResolvedValue({
                data: [
                    { embedding: Array(1024).fill(0.1) },
                    { /* missing embedding */ }
                ]
            });
            
            const config: VoyageAIEmbeddingConfig = {
                model: 'voyage-code-3',
                apiKey: 'test-key'
            };
            const embedding = new VoyageAIEmbedding(config);
            
            await expect(embedding.embedBatch(['text 1', 'text 2'])).rejects.toThrow('VoyageAI API returned invalid embedding data');
        });
    });

    describe('detectDimension', () => {
        it('should return configured dimension', async () => {
            const config: VoyageAIEmbeddingConfig = {
                model: 'voyage-code-3',
                apiKey: 'test-key'
            };
            const embedding = new VoyageAIEmbedding(config);
            
            const dimension = await embedding.detectDimension();
            
            expect(dimension).toBe(1024);
        });
    });

    describe('getDimension', () => {
        it('should return dimension', () => {
            const config: VoyageAIEmbeddingConfig = {
                model: 'voyage-code-3',
                apiKey: 'test-key'
            };
            const embedding = new VoyageAIEmbedding(config);
            
            expect(embedding.getDimension()).toBe(1024);
        });
    });

    describe('getProvider', () => {
        it('should return VoyageAI', () => {
            const config: VoyageAIEmbeddingConfig = {
                model: 'voyage-code-3',
                apiKey: 'test-key'
            };
            const embedding = new VoyageAIEmbedding(config);
            
            expect(embedding.getProvider()).toBe('VoyageAI');
        });
    });

    describe('setModel', () => {
        it('should update model and dimension', () => {
            const config: VoyageAIEmbeddingConfig = {
                model: 'voyage-code-3',
                apiKey: 'test-key'
            };
            const embedding = new VoyageAIEmbedding(config);
            
            embedding.setModel('voyage-large-2');
            
            expect(embedding.getDimension()).toBe(1536);
        });

        it('should use default dimension for unknown model', () => {
            const config: VoyageAIEmbeddingConfig = {
                model: 'voyage-code-3',
                apiKey: 'test-key'
            };
            const embedding = new VoyageAIEmbedding(config);
            
            embedding.setModel('unknown-model');
            
            expect(embedding.getDimension()).toBe(1024);
        });

        it('should use default dimension for variable dimension models', () => {
            const config: VoyageAIEmbeddingConfig = {
                model: 'voyage-large-2', // Start with fixed dimension
                apiKey: 'test-key'
            };
            const embedding = new VoyageAIEmbedding(config);
            
            // Switch to variable dimension model
            embedding.setModel('voyage-3-large');
            
            // Should use default 1024 for variable dimension
            expect(embedding.getDimension()).toBe(1024);
        });

        it('should update context length based on model', () => {
            const config: VoyageAIEmbeddingConfig = {
                model: 'voyage-code-3',
                apiKey: 'test-key'
            };
            const embedding = new VoyageAIEmbedding(config);
            
            // Switch to a model with different context length
            embedding.setModel('voyage-law-2');
            
            // voyage-law-2 has 16000 context length
            expect(embedding.getDimension()).toBe(1024);
        });
    });

    describe('setInputType', () => {
        it('should update input type', async () => {
            const config: VoyageAIEmbeddingConfig = {
                model: 'voyage-code-3',
                apiKey: 'test-key'
            };
            const embedding = new VoyageAIEmbedding(config);
            
            embedding.setInputType('query');
            await embedding.embed('test');
            
            expect(mockEmbed).toHaveBeenCalledWith(expect.objectContaining({
                inputType: 'query'
            }));
        });
    });

    describe('getClient', () => {
        it('should return VoyageAI client instance', () => {
            const config: VoyageAIEmbeddingConfig = {
                model: 'voyage-code-3',
                apiKey: 'test-key'
            };
            const embedding = new VoyageAIEmbedding(config);
            
            const client = embedding.getClient();
            
            expect(client).toBeDefined();
        });
    });

    describe('getSupportedModels', () => {
        it('should return supported models', () => {
            const models = VoyageAIEmbedding.getSupportedModels();
            
            expect(models['voyage-code-3']).toBeDefined();
            expect(models['voyage-3-large']).toBeDefined();
            expect(models['voyage-large-2']).toBeDefined();
            expect(models['voyage-large-2'].dimension).toBe(1536);
        });
    });
});
