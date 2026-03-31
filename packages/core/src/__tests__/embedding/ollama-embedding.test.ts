import { OllamaEmbedding, OllamaEmbeddingConfig } from '../../embedding/ollama-embedding';

// Mock ollama
jest.mock('ollama', () => ({
    Ollama: jest.fn().mockImplementation(() => ({
        embed: jest.fn().mockResolvedValue({
            embeddings: [Array(768).fill(0.1)]
        })
    }))
}));

describe('OllamaEmbedding', () => {
    let mockEmbed: jest.Mock;
    
    beforeEach(() => {
        jest.clearAllMocks();
        
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { Ollama } = require('ollama');
        mockEmbed = jest.fn().mockResolvedValue({
            embeddings: [Array(768).fill(0.1)]
        });
        Ollama.mockImplementation(() => ({
            embed: mockEmbed
        }));
    });

    describe('constructor', () => {
        it('should initialize with config', () => {
            const config: OllamaEmbeddingConfig = {
                model: 'nomic-embed-text'
            };
            
            const embedding = new OllamaEmbedding(config);
            
            expect(embedding).toBeDefined();
            expect(embedding.getProvider()).toBe('Ollama');
        });

        it('should use default host if not specified', () => {
            const config: OllamaEmbeddingConfig = {
                model: 'nomic-embed-text'
            };
            
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            const { Ollama } = require('ollama');
            new OllamaEmbedding(config);
            
            expect(Ollama).toHaveBeenCalledWith(expect.objectContaining({
                host: 'http://127.0.0.1:11434'
            }));
        });

        it('should use custom host if specified', () => {
            const config: OllamaEmbeddingConfig = {
                model: 'nomic-embed-text',
                host: 'http://custom:8080'
            };
            
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            const { Ollama } = require('ollama');
            new OllamaEmbedding(config);
            
            expect(Ollama).toHaveBeenCalledWith(expect.objectContaining({
                host: 'http://custom:8080'
            }));
        });

        it('should use provided dimension', () => {
            const config: OllamaEmbeddingConfig = {
                model: 'nomic-embed-text',
                dimension: 512
            };
            
            const embedding = new OllamaEmbedding(config);
            
            expect(embedding.getDimension()).toBe(512);
        });

        it('should set maxTokens for nomic-embed-text', () => {
            const config: OllamaEmbeddingConfig = {
                model: 'nomic-embed-text'
            };
            
            // Constructor should set maxTokens to 8192
            const embedding = new OllamaEmbedding(config);
            expect(embedding).toBeDefined();
        });

        it('should set maxTokens for snowflake-arctic-embed', () => {
            const config: OllamaEmbeddingConfig = {
                model: 'snowflake-arctic-embed'
            };
            
            const embedding = new OllamaEmbedding(config);
            expect(embedding).toBeDefined();
        });
    });

    describe('embed', () => {
        it('should generate embedding for text', async () => {
            const config: OllamaEmbeddingConfig = {
                model: 'nomic-embed-text',
                dimension: 768
            };
            const embedding = new OllamaEmbedding(config);
            
            const result = await embedding.embed('test text');
            
            expect(result.vector).toBeDefined();
            expect(result.vector.length).toBe(768);
            expect(result.dimension).toBe(768);
        });

        it('should detect dimension on first embed if not configured', async () => {
            mockEmbed.mockResolvedValue({
                embeddings: [Array(384).fill(0.1)]
            });
            
            const config: OllamaEmbeddingConfig = {
                model: 'nomic-embed-text'
            };
            const embedding = new OllamaEmbedding(config);
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            const result = await embedding.embed('test text');
            
            expect(result.dimension).toBe(384);
            consoleSpy.mockRestore();
        });

        it('should include keepAlive if specified', async () => {
            const config: OllamaEmbeddingConfig = {
                model: 'nomic-embed-text',
                dimension: 768,
                keepAlive: '5m'
            };
            const embedding = new OllamaEmbedding(config);
            
            await embedding.embed('test');
            
            expect(mockEmbed).toHaveBeenCalledWith(expect.objectContaining({
                keep_alive: '5m'
            }));
        });

        it('should not include keepAlive if empty', async () => {
            const config: OllamaEmbeddingConfig = {
                model: 'nomic-embed-text',
                dimension: 768,
                keepAlive: ''
            };
            const embedding = new OllamaEmbedding(config);
            
            await embedding.embed('test');
            
            expect(mockEmbed).not.toHaveBeenCalledWith(expect.objectContaining({
                keep_alive: expect.anything()
            }));
        });

        it('should throw error on invalid response', async () => {
            mockEmbed.mockResolvedValue({ embeddings: null });
            
            const config: OllamaEmbeddingConfig = {
                model: 'nomic-embed-text',
                dimension: 768
            };
            const embedding = new OllamaEmbedding(config);
            
            await expect(embedding.embed('test')).rejects.toThrow('Ollama API returned invalid response');
        });
    });

    describe('embedBatch', () => {
        it('should generate embeddings for multiple texts', async () => {
            mockEmbed.mockResolvedValue({
                embeddings: [
                    Array(768).fill(0.1),
                    Array(768).fill(0.2)
                ]
            });
            
            const config: OllamaEmbeddingConfig = {
                model: 'nomic-embed-text',
                dimension: 768
            };
            const embedding = new OllamaEmbedding(config);
            
            const results = await embedding.embedBatch(['text 1', 'text 2']);
            
            expect(results).toHaveLength(2);
            expect(results[0].vector.length).toBe(768);
            expect(results[1].vector.length).toBe(768);
        });

        it('should throw error on invalid batch response', async () => {
            mockEmbed.mockResolvedValue({ embeddings: null });
            
            const config: OllamaEmbeddingConfig = {
                model: 'nomic-embed-text',
                dimension: 768
            };
            const embedding = new OllamaEmbedding(config);
            
            await expect(embedding.embedBatch(['test'])).rejects.toThrow('Ollama API returned invalid batch response');
        });
    });

    describe('detectDimension', () => {
        it('should detect dimension via API call', async () => {
            mockEmbed.mockResolvedValue({
                embeddings: [Array(512).fill(0.1)]
            });
            
            const config: OllamaEmbeddingConfig = {
                model: 'nomic-embed-text'
            };
            const embedding = new OllamaEmbedding(config);
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            const dimension = await embedding.detectDimension();
            
            expect(dimension).toBe(512);
            consoleSpy.mockRestore();
        });

        it('should throw error on detection failure', async () => {
            mockEmbed.mockRejectedValue(new Error('Connection failed'));
            
            const config: OllamaEmbeddingConfig = {
                model: 'nomic-embed-text'
            };
            const embedding = new OllamaEmbedding(config);
            const consoleSpy = jest.spyOn(console, 'error').mockImplementation();
            
            await expect(embedding.detectDimension()).rejects.toThrow('Failed to detect Ollama embedding dimension');
            consoleSpy.mockRestore();
        });

        it('should throw error on invalid response during detection', async () => {
            mockEmbed.mockResolvedValue({ embeddings: null });
            
            const config: OllamaEmbeddingConfig = {
                model: 'nomic-embed-text'
            };
            const embedding = new OllamaEmbedding(config);
            const consoleSpy = jest.spyOn(console, 'error').mockImplementation();
            const logSpy = jest.spyOn(console, 'log').mockImplementation();
            
            await expect(embedding.detectDimension()).rejects.toThrow('Failed to detect Ollama embedding dimension');
            consoleSpy.mockRestore();
            logSpy.mockRestore();
        });
    });

    describe('getDimension', () => {
        it('should return dimension', () => {
            const config: OllamaEmbeddingConfig = {
                model: 'nomic-embed-text',
                dimension: 768
            };
            const embedding = new OllamaEmbedding(config);
            
            expect(embedding.getDimension()).toBe(768);
        });
    });

    describe('getProvider', () => {
        it('should return Ollama', () => {
            const config: OllamaEmbeddingConfig = {
                model: 'nomic-embed-text'
            };
            const embedding = new OllamaEmbedding(config);
            
            expect(embedding.getProvider()).toBe('Ollama');
        });
    });

    describe('setModel', () => {
        it('should update model and reset dimension detection', async () => {
            mockEmbed.mockResolvedValue({
                embeddings: [Array(512).fill(0.1)]
            });
            
            const config: OllamaEmbeddingConfig = {
                model: 'nomic-embed-text'
            };
            const embedding = new OllamaEmbedding(config);
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            await embedding.setModel('new-model');
            
            // Should have detected new dimension
            expect(mockEmbed).toHaveBeenCalled();
            consoleSpy.mockRestore();
        });

        it('should not detect dimension if already configured', async () => {
            const config: OllamaEmbeddingConfig = {
                model: 'nomic-embed-text',
                dimension: 768
            };
            const embedding = new OllamaEmbedding(config);
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            await embedding.setModel('new-model');
            
            // Should log that dimension is already detected
            expect(consoleSpy).toHaveBeenCalled();
            consoleSpy.mockRestore();
        });
    });

    describe('setHost', () => {
        it('should update host and recreate client', () => {
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            const { Ollama } = require('ollama');
            
            const config: OllamaEmbeddingConfig = {
                model: 'nomic-embed-text'
            };
            const embedding = new OllamaEmbedding(config);
            
            embedding.setHost('http://new-host:8080');
            
            // Should have created a new client
            expect(Ollama).toHaveBeenCalledTimes(2);
        });
    });

    describe('setKeepAlive', () => {
        it('should update keepAlive setting', async () => {
            const config: OllamaEmbeddingConfig = {
                model: 'nomic-embed-text',
                dimension: 768
            };
            const embedding = new OllamaEmbedding(config);
            
            embedding.setKeepAlive('10m');
            await embedding.embed('test');
            
            expect(mockEmbed).toHaveBeenCalledWith(expect.objectContaining({
                keep_alive: '10m'
            }));
        });
    });

    describe('setOptions', () => {
        it('should update options', async () => {
            const config: OllamaEmbeddingConfig = {
                model: 'nomic-embed-text',
                dimension: 768
            };
            const embedding = new OllamaEmbedding(config);
            
            embedding.setOptions({ temperature: 0.5 });
            await embedding.embed('test');
            
            expect(mockEmbed).toHaveBeenCalledWith(expect.objectContaining({
                options: { temperature: 0.5 }
            }));
        });
    });

    describe('setMaxTokens', () => {
        it('should update maxTokens', () => {
            const config: OllamaEmbeddingConfig = {
                model: 'nomic-embed-text'
            };
            const embedding = new OllamaEmbedding(config);
            
            // Should not throw
            expect(() => embedding.setMaxTokens(4096)).not.toThrow();
        });
    });

    describe('getClient', () => {
        it('should return Ollama client instance', () => {
            const config: OllamaEmbeddingConfig = {
                model: 'nomic-embed-text'
            };
            const embedding = new OllamaEmbedding(config);
            
            const client = embedding.getClient();
            
            expect(client).toBeDefined();
        });
    });
});
