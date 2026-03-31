import { Embedding, EmbeddingVector } from '../../embedding/base-embedding';

// Concrete implementation for testing the abstract base class
class TestEmbedding extends Embedding {
    protected maxTokens: number = 8191;
    private testDimension: number = 1536;
    private embedError: Error | null = null;
    private batchError: Error | null = null;

    constructor(options?: { maxTokens?: number; dimension?: number }) {
        super();
        if (options?.maxTokens) this.maxTokens = options.maxTokens;
        if (options?.dimension) this.testDimension = options.dimension;
    }

    setEmbedError(error: Error | null) {
        this.embedError = error;
    }

    setBatchError(error: Error | null) {
        this.batchError = error;
    }

    async detectDimension(_testText?: string): Promise<number> {
        return this.testDimension;
    }

    async embed(text: string): Promise<EmbeddingVector> {
        if (this.embedError) throw this.embedError;
        
        // Process the text through preprocessText
        const processedText = this.preprocessText(text);
        
        // Generate a mock embedding based on the processed text length
        const vector = Array(this.testDimension).fill(0).map((_, i) => 
            Math.sin(i * 0.01 + processedText.length * 0.001)
        );
        
        return {
            vector,
            dimension: this.testDimension
        };
    }

    async embedBatch(texts: string[]): Promise<EmbeddingVector[]> {
        if (this.batchError) throw this.batchError;
        
        // Process texts through preprocessTexts
        const processedTexts = this.preprocessTexts(texts);
        
        return processedTexts.map((text, idx) => ({
            vector: Array(this.testDimension).fill(0).map((_, i) => 
                Math.sin(i * 0.01 + text.length * 0.001 + idx * 0.1)
            ),
            dimension: this.testDimension
        }));
    }

    getDimension(): number {
        return this.testDimension;
    }

    getProvider(): string {
        return 'test';
    }

    // Expose protected methods for testing
    public testPreprocessText(text: string): string {
        return this.preprocessText(text);
    }

    public testPreprocessTexts(texts: string[]): string[] {
        return this.preprocessTexts(texts);
    }
}

describe('Embedding (base class)', () => {
    let embedding: TestEmbedding;

    beforeEach(() => {
        embedding = new TestEmbedding();
    });

    describe('preprocessText', () => {
        it('should return single space for empty string', () => {
            const result = embedding.testPreprocessText('');
            expect(result).toBe(' ');
        });

        it('should return text as-is when within token limit', () => {
            const text = 'Hello, world!';
            const result = embedding.testPreprocessText(text);
            expect(result).toBe(text);
        });

        it('should truncate text when exceeding token limit', () => {
            // Create embedding with very small maxTokens for testing
            const smallEmbedding = new TestEmbedding({ maxTokens: 10 });
            
            // maxTokens = 10, maxChars = 10 * 4 = 40
            const longText = 'A'.repeat(100);
            const result = smallEmbedding.testPreprocessText(longText);
            
            expect(result.length).toBe(40); // 10 tokens * 4 chars
            expect(result).toBe('A'.repeat(40));
        });

        it('should handle text exactly at the limit', () => {
            const smallEmbedding = new TestEmbedding({ maxTokens: 10 });
            
            // maxChars = 40
            const exactText = 'A'.repeat(40);
            const result = smallEmbedding.testPreprocessText(exactText);
            
            expect(result.length).toBe(40);
            expect(result).toBe(exactText);
        });

        it('should handle text just under the limit', () => {
            const smallEmbedding = new TestEmbedding({ maxTokens: 10 });
            
            const underText = 'A'.repeat(39);
            const result = smallEmbedding.testPreprocessText(underText);
            
            expect(result.length).toBe(39);
            expect(result).toBe(underText);
        });

        it('should handle unicode characters', () => {
            const unicodeText = '你好世界';
            const result = embedding.testPreprocessText(unicodeText);
            expect(result).toBe(unicodeText);
        });

        it('should handle special characters', () => {
            const specialText = '!@#$%^&*()_+{}|:"<>?';
            const result = embedding.testPreprocessText(specialText);
            expect(result).toBe(specialText);
        });

        it('should handle whitespace-only text', () => {
            const whitespaceText = '   \t\n  ';
            const result = embedding.testPreprocessText(whitespaceText);
            expect(result).toBe(whitespaceText);
        });
    });

    describe('preprocessTexts', () => {
        it('should process array of texts', () => {
            const texts = ['Hello', '', 'World'];
            const results = embedding.testPreprocessTexts(texts);
            
            expect(results).toEqual(['Hello', ' ', 'World']);
        });

        it('should handle empty array', () => {
            const results = embedding.testPreprocessTexts([]);
            expect(results).toEqual([]);
        });

        it('should truncate all texts that exceed limit', () => {
            const smallEmbedding = new TestEmbedding({ maxTokens: 5 });
            // maxChars = 20
            
            const texts = ['A'.repeat(50), 'B'.repeat(10), 'C'.repeat(30)];
            const results = smallEmbedding.testPreprocessTexts(texts);
            
            expect(results[0].length).toBe(20);
            expect(results[1].length).toBe(10); // Unchanged, under limit
            expect(results[2].length).toBe(20);
        });
    });

    describe('embed', () => {
        it('should generate embedding vector', async () => {
            const result = await embedding.embed('Hello, world!');
            
            expect(result.vector).toHaveLength(1536);
            expect(result.dimension).toBe(1536);
            expect(result.vector.every(v => typeof v === 'number')).toBe(true);
        });

        it('should handle empty string', async () => {
            const result = await embedding.embed('');
            
            // Empty string gets converted to single space
            expect(result.vector).toHaveLength(1536);
            expect(result.dimension).toBe(1536);
        });

        it('should throw error when embedError is set', async () => {
            embedding.setEmbedError(new Error('Embed failed'));
            
            await expect(embedding.embed('test')).rejects.toThrow('Embed failed');
        });

        it('should generate different vectors for different texts', async () => {
            const result1 = await embedding.embed('Hello');
            const result2 = await embedding.embed('Goodbye');
            
            // Vectors should be different (at least first element)
            expect(result1.vector[0]).not.toBe(result2.vector[0]);
        });
    });

    describe('embedBatch', () => {
        it('should generate embedding vectors for batch', async () => {
            const texts = ['Hello', 'World', 'Test'];
            const results = await embedding.embedBatch(texts);
            
            expect(results).toHaveLength(3);
            results.forEach(result => {
                expect(result.vector).toHaveLength(1536);
                expect(result.dimension).toBe(1536);
            });
        });

        it('should handle empty batch', async () => {
            const results = await embedding.embedBatch([]);
            expect(results).toHaveLength(0);
        });

        it('should handle batch with empty strings', async () => {
            const texts = ['Hello', '', 'World'];
            const results = await embedding.embedBatch(texts);
            
            expect(results).toHaveLength(3);
            // All should have valid vectors
            results.forEach(result => {
                expect(result.vector).toHaveLength(1536);
            });
        });

        it('should throw error when batchError is set', async () => {
            embedding.setBatchError(new Error('Batch failed'));
            
            await expect(embedding.embedBatch(['test'])).rejects.toThrow('Batch failed');
        });

        it('should generate unique vectors for each text in batch', async () => {
            const texts = ['A', 'B', 'C'];
            const results = await embedding.embedBatch(texts);
            
            // Each result should have different vectors
            expect(results[0].vector[0]).not.toBe(results[1].vector[0]);
            expect(results[1].vector[0]).not.toBe(results[2].vector[0]);
        });
    });

    describe('detectDimension', () => {
        it('should return the dimension', async () => {
            const dimension = await embedding.detectDimension();
            expect(dimension).toBe(1536);
        });

        it('should return custom dimension', async () => {
            const customEmbedding = new TestEmbedding({ dimension: 768 });
            const dimension = await customEmbedding.detectDimension();
            expect(dimension).toBe(768);
        });

        it('should accept optional test text', async () => {
            const dimension = await embedding.detectDimension('test text');
            expect(dimension).toBe(1536);
        });
    });

    describe('getDimension', () => {
        it('should return the dimension', () => {
            expect(embedding.getDimension()).toBe(1536);
        });

        it('should return custom dimension', () => {
            const customEmbedding = new TestEmbedding({ dimension: 512 });
            expect(customEmbedding.getDimension()).toBe(512);
        });
    });

    describe('getProvider', () => {
        it('should return provider name', () => {
            expect(embedding.getProvider()).toBe('test');
        });
    });

    describe('EmbeddingVector interface', () => {
        it('should have correct structure', async () => {
            const result = await embedding.embed('test');
            
            expect(result).toHaveProperty('vector');
            expect(result).toHaveProperty('dimension');
            expect(Array.isArray(result.vector)).toBe(true);
            expect(typeof result.dimension).toBe('number');
        });
    });

    describe('edge cases', () => {
        it('should handle very long text', async () => {
            const longText = 'word '.repeat(10000);
            const result = await embedding.embed(longText);
            
            expect(result.vector).toHaveLength(1536);
        });

        it('should handle single character', async () => {
            const result = await embedding.embed('a');
            expect(result.vector).toHaveLength(1536);
        });

        it('should handle newlines and tabs', async () => {
            const text = 'Line1\nLine2\tTabbed';
            const result = await embedding.embed(text);
            expect(result.vector).toHaveLength(1536);
        });

        it('should handle batch with various sizes', async () => {
            const texts = [
                'short',
                'A'.repeat(1000),
                '',
                'medium length text here',
                '中文文本'
            ];
            const results = await embedding.embedBatch(texts);
            
            expect(results).toHaveLength(5);
            results.forEach(result => {
                expect(result.vector).toHaveLength(1536);
            });
        });
    });
});
