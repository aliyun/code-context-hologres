/**
 * Integration Tests for OpenAIEmbedding
 *
 * Tests OpenAIEmbedding (using DashScope text-embedding-v4) against the real API.
 * Requires environment variables:
 *   - OPENAI_API_KEY (DashScope API key)
 *
 * Run with: pnpm test:integration
 */

import { OpenAIEmbedding } from '../../embedding/openai-embedding';
import {
    createTestEmbedding,
    isEnvConfigured,
} from './setup';

// Skip all tests if environment is not configured
const skipTests = !isEnvConfigured();
const describeIf = skipTests ? describe.skip : describe;

/**
 * Calculate cosine similarity between two vectors
 */
function cosineSimilarity(a: number[], b: number[]): number {
    if (a.length !== b.length) {
        throw new Error('Vectors must have the same length');
    }
    let dotProduct = 0;
    let normA = 0;
    let normB = 0;
    for (let i = 0; i < a.length; i++) {
        dotProduct += a[i] * b[i];
        normA += a[i] * a[i];
        normB += b[i] * b[i];
    }
    if (normA === 0 || normB === 0) {
        return 0;
    }
    return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

describeIf('OpenAIEmbedding Integration Tests', () => {
    let embedding: OpenAIEmbedding;

    beforeAll(() => {
        embedding = createTestEmbedding();
    });

    // ─────────────────────────────────────────────────────────────────────────
    // Single Text Embedding
    // ─────────────────────────────────────────────────────────────────────────

    describe('Single Text Embedding (embed)', () => {
        it('should generate embedding for a single text', async () => {
            const result = await embedding.embed('Hello, world!');

            expect(result).toBeDefined();
            expect(result.vector).toBeDefined();
            expect(Array.isArray(result.vector)).toBe(true);
            expect(result.vector.length).toBeGreaterThan(0);
            expect(result.dimension).toBe(result.vector.length);
        });

        it('should generate consistent dimension vectors', async () => {
            const result1 = await embedding.embed('First text');
            const result2 = await embedding.embed('Second text');

            expect(result1.dimension).toBe(result2.dimension);
            expect(result1.vector.length).toBe(result2.vector.length);
        });

        it('should handle code snippets', async () => {
            const codeSnippet = `
                function fibonacci(n: number): number {
                    if (n <= 1) return n;
                    return fibonacci(n - 1) + fibonacci(n - 2);
                }
            `;
            const result = await embedding.embed(codeSnippet);

            expect(result.vector.length).toBeGreaterThan(0);
            // All values should be valid numbers
            expect(result.vector.every(v => typeof v === 'number' && !isNaN(v))).toBe(true);
        });

        it('should handle empty string (preprocessed to space)', async () => {
            const result = await embedding.embed('');

            expect(result.vector).toBeDefined();
            expect(result.vector.length).toBeGreaterThan(0);
        });
    });

    // ─────────────────────────────────────────────────────────────────────────
    // Batch Embedding
    // ─────────────────────────────────────────────────────────────────────────

    describe('Batch Embedding (embedBatch)', () => {
        it('should generate embeddings for multiple texts', async () => {
            const texts = [
                'JavaScript function declaration',
                'Python class definition',
                'TypeScript interface',
            ];

            const results = await embedding.embedBatch(texts);

            expect(results.length).toBe(3);
            results.forEach((result, _i) => {
                expect(result.vector.length).toBeGreaterThan(0);
                expect(result.dimension).toBe(result.vector.length);
            });
        });

        it('should return vectors with consistent dimensions', async () => {
            const texts = ['Short text', 'A much longer text with more words and content'];
            const results = await embedding.embedBatch(texts);

            expect(results[0].dimension).toBe(results[1].dimension);
        });

        it('should handle single item batch', async () => {
            const texts = ['Single item'];
            const results = await embedding.embedBatch(texts);

            expect(results.length).toBe(1);
            expect(results[0].vector.length).toBeGreaterThan(0);
        });

        it('should handle empty array', async () => {
            const results = await embedding.embedBatch([]);

            expect(results.length).toBe(0);
        });
    });

    // ─────────────────────────────────────────────────────────────────────────
    // Dimension Detection
    // ─────────────────────────────────────────────────────────────────────────

    describe('Dimension Detection', () => {
        it('should detect dimension for custom model', async () => {
            // text-embedding-v4 is a custom model (not in knownModels)
            // so detectDimension will make an API call
            const dimension = await embedding.detectDimension();

            expect(dimension).toBeGreaterThan(0);
            // text-embedding-v4 typically uses 1024 or 1536 dimensions
            expect([1024, 1536, 2048, 3072]).toContain(dimension);
        });

        it('should return consistent dimension on multiple calls', async () => {
            const dim1 = await embedding.detectDimension();
            const dim2 = await embedding.detectDimension();

            expect(dim1).toBe(dim2);
        });

        it('should match getDimension after detection', async () => {
            const detected = await embedding.detectDimension();
            const getDim = embedding.getDimension();

            expect(detected).toBe(getDim);
        });
    });

    // ─────────────────────────────────────────────────────────────────────────
    // getDimension and getProvider
    // ─────────────────────────────────────────────────────────────────────────

    describe('getDimension and getProvider', () => {
        it('should return dimension after initialization', async () => {
            // First ensure dimension is detected
            await embedding.detectDimension();

            const dimension = embedding.getDimension();
            expect(dimension).toBeGreaterThan(0);
        });

        it('should return correct provider name', () => {
            const provider = embedding.getProvider();
            expect(provider).toBe('OpenAI');
        });
    });

    // ─────────────────────────────────────────────────────────────────────────
    // Vector Quality - Semantic Similarity
    // ─────────────────────────────────────────────────────────────────────────

    describe('Vector Quality - Semantic Similarity', () => {
        it('should produce similar vectors for semantically similar texts', async () => {
            const results = await embedding.embedBatch([
                'JavaScript function declaration',
                'JavaScript function expression',
                'quantum physics theory',
            ]);

            const jsDeclaration = results[0].vector;
            const jsExpression = results[1].vector;
            const physics = results[2].vector;

            // Similarity between JS declaration and expression should be high
            const jsSimilarity = cosineSimilarity(jsDeclaration, jsExpression);
            // Similarity between JS and physics should be low
            const crossSimilarity = cosineSimilarity(jsDeclaration, physics);

            console.log(`JS declaration vs JS expression similarity: ${jsSimilarity.toFixed(4)}`);
            console.log(`JS declaration vs physics similarity: ${crossSimilarity.toFixed(4)}`);

            expect(jsSimilarity).toBeGreaterThan(crossSimilarity);
            expect(jsSimilarity).toBeGreaterThan(0.5); // Similar texts should have similarity > 0.5
        });

        it('should distinguish between different programming concepts', async () => {
            const results = await embedding.embedBatch([
                'database connection pooling',
                'SQL query optimization',
                'machine learning neural network',
            ]);

            const dbConnection = results[0].vector;
            const sqlQuery = results[1].vector;
            const mlNetwork = results[2].vector;

            // DB and SQL are more related than DB and ML
            const dbSqlSimilarity = cosineSimilarity(dbConnection, sqlQuery);
            const dbMlSimilarity = cosineSimilarity(dbConnection, mlNetwork);

            console.log(`DB connection vs SQL query similarity: ${dbSqlSimilarity.toFixed(4)}`);
            console.log(`DB connection vs ML network similarity: ${dbMlSimilarity.toFixed(4)}`);

            expect(dbSqlSimilarity).toBeGreaterThan(dbMlSimilarity);
        });

        it('should recognize code patterns', async () => {
            const results = await embedding.embedBatch([
                'class UserService { constructor() { this.users = []; } }',
                'class ProductService { constructor() { this.products = []; } }',
                'SELECT * FROM users WHERE id = 1',
            ]);

            const userService = results[0].vector;
            const productService = results[1].vector;
            const sqlQuery = results[2].vector;

            // Two service classes should be more similar to each other
            const classSimilarity = cosineSimilarity(userService, productService);
            const classSqlSimilarity = cosineSimilarity(userService, sqlQuery);

            console.log(`UserService vs ProductService similarity: ${classSimilarity.toFixed(4)}`);
            console.log(`UserService vs SQL query similarity: ${classSqlSimilarity.toFixed(4)}`);

            expect(classSimilarity).toBeGreaterThan(classSqlSimilarity);
        });
    });

    // ─────────────────────────────────────────────────────────────────────────
    // Edge Cases
    // ─────────────────────────────────────────────────────────────────────────

    describe('Edge Cases', () => {
        it('should handle Unicode text', async () => {
            const result = await embedding.embed('你好世界 こんにちは 🚀');

            expect(result.vector.length).toBeGreaterThan(0);
            expect(result.vector.every(v => typeof v === 'number' && !isNaN(v))).toBe(true);
        });

        it('should handle long text (truncation)', async () => {
            // Create a very long text
            const longText = 'function test() { return true; } '.repeat(1000);
            const result = await embedding.embed(longText);

            expect(result.vector.length).toBeGreaterThan(0);
        });

        it('should handle special characters', async () => {
            const specialText = '`~!@#$%^&*()_+-=[]{}|;\':",./<>?';
            const result = await embedding.embed(specialText);

            expect(result.vector.length).toBeGreaterThan(0);
        });

        it('should handle whitespace-only text', async () => {
            const result = await embedding.embed('   \n\t   ');

            expect(result.vector.length).toBeGreaterThan(0);
        });
    });
});
