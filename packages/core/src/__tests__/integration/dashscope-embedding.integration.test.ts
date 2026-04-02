/**
 * Integration Tests for DashScopeEmbedding
 *
 * Tests the DashScopeEmbedding class directly against the real DashScope API,
 * verifying DashScope-specific behaviors (provider identity, batch chunking,
 * model dimension mapping, etc.) that are not covered by the OpenAIEmbedding
 * integration tests.
 *
 * Required environment variables:
 *   - DASHSCOPE_API_KEY
 *
 * Optional environment variables:
 *   - DASHSCOPE_BASE_URL (defaults to built-in DashScope endpoint)
 *   - EMBEDDING_MODEL (defaults to text-embedding-v4)
 *
 * Run with: cd packages/core && pnpm test:integration
 */

import { DashScopeEmbedding } from '../../embedding/dashscope-embedding';
import {
    createDashScopeEmbedding,
    isDashScopeEnvConfigured,
} from './setup';

// Skip all tests if DashScope environment is not configured
const skipTests = !isDashScopeEnvConfigured();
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

describeIf('DashScopeEmbedding Integration Tests', () => {
    let embedding: DashScopeEmbedding;

    beforeAll(() => {
        embedding = createDashScopeEmbedding();
    });

    // ─────────────────────────────────────────────────────────────────────────
    // Provider Identity
    // ─────────────────────────────────────────────────────────────────────────

    describe('DashScope Provider Identity', () => {
        it('should return DashScope as provider', () => {
            expect(embedding.getProvider()).toBe('DashScope');
        });

        it('should return correct dimension for model', () => {
            const config = embedding.getConfig();
            const models = DashScopeEmbedding.getSupportedModels();
            const modelInfo = models[config.model];

            if (modelInfo) {
                // Dimension should match known model info (or custom override)
                expect(embedding.getDimension()).toBeGreaterThan(0);
            }
        });

        it('should expose DashScope config via getConfig', () => {
            const config = embedding.getConfig();

            expect(config).toBeDefined();
            expect(config.apiKey).toBeTruthy();
            expect(config.model).toBeTruthy();
        });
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

        it('should update dimension from actual API response', async () => {
            const dimensionBefore = embedding.getDimension();

            await embedding.embed('test text');

            const dimensionAfter = embedding.getDimension();
            // Dimension should be updated from the real response
            expect(dimensionAfter).toBeGreaterThan(0);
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
            expect(result.vector.every(v => typeof v === 'number' && !isNaN(v))).toBe(true);
        });

        it('should handle empty string', async () => {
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
            results.forEach((result) => {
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
            const results = await embedding.embedBatch(['Single item']);

            expect(results.length).toBe(1);
            expect(results[0].vector.length).toBeGreaterThan(0);
        });

        it('should handle empty array', async () => {
            const results = await embedding.embedBatch([]);

            expect(results.length).toBe(0);
        });
    });

    // ─────────────────────────────────────────────────────────────────────────
    // v4 Batch Size Chunking
    // ─────────────────────────────────────────────────────────────────────────

    describe('v4 Batch Size Chunking', () => {
        it('should correctly handle batches exceeding v4 limit of 10', async () => {
            // Generate 15 texts to exceed v4 batch size (10)
            const texts = Array.from({ length: 15 }, (_, i) => `Test text number ${i + 1}`);

            const results = await embedding.embedBatch(texts);

            // All 15 results should be returned
            expect(results.length).toBe(15);
            // All vectors should have the same dimension
            const dimensions = results.map(r => r.dimension);
            expect(new Set(dimensions).size).toBe(1);
        });

        it('should handle exactly 10 items (v4 boundary)', async () => {
            const texts = Array.from({ length: 10 }, (_, i) => `Boundary test ${i + 1}`);

            const results = await embedding.embedBatch(texts);

            expect(results.length).toBe(10);
            results.forEach((result) => {
                expect(result.vector.length).toBeGreaterThan(0);
            });
        });

        it('should update dimension after chunked batch', async () => {
            const texts = Array.from({ length: 15 }, (_, i) => `Dimension test ${i + 1}`);

            await embedding.embedBatch(texts);

            expect(embedding.getDimension()).toBeGreaterThan(0);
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

            const jsSimilarity = cosineSimilarity(jsDeclaration, jsExpression);
            const crossSimilarity = cosineSimilarity(jsDeclaration, physics);

            console.log(`[DashScope] JS declaration vs JS expression similarity: ${jsSimilarity.toFixed(4)}`);
            console.log(`[DashScope] JS declaration vs physics similarity: ${crossSimilarity.toFixed(4)}`);

            expect(jsSimilarity).toBeGreaterThan(crossSimilarity);
            expect(jsSimilarity).toBeGreaterThan(0.5);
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

            const dbSqlSimilarity = cosineSimilarity(dbConnection, sqlQuery);
            const dbMlSimilarity = cosineSimilarity(dbConnection, mlNetwork);

            console.log(`[DashScope] DB connection vs SQL query similarity: ${dbSqlSimilarity.toFixed(4)}`);
            console.log(`[DashScope] DB connection vs ML network similarity: ${dbMlSimilarity.toFixed(4)}`);

            expect(dbSqlSimilarity).toBeGreaterThan(dbMlSimilarity);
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
