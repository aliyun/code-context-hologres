/**
 * Integration Tests for HologresVectorDatabase
 *
 * Tests all public methods of HologresVectorDatabase against a real Hologres instance.
 * Requires environment variables:
 *   - HOLOGRES_HOST, HOLOGRES_USER, HOLOGRES_PASSWORD
 *   - OPENAI_API_KEY (for embedding generation)
 *
 * Run with: pnpm test:integration
 */

import { HologresVectorDatabase } from '../../vectordb/hologres-vectordb';
import { VectorDocument } from '../../vectordb/types';
import {
    createTestDB,
    createTestEmbedding,
    getTestCollectionName,
    cleanupTestCollection,
    isEnvConfigured,
} from './setup';

// Skip all tests if environment is not configured
const skipTests = !isEnvConfigured();
const describeIf = skipTests ? describe.skip : describe;

describeIf('HologresVectorDatabase Integration Tests', () => {
    let db: HologresVectorDatabase;
    const collectionsToCleanup: string[] = [];

    beforeAll(async () => {
        db = await createTestDB();
    });

    afterAll(async () => {
        // Cleanup all test collections
        for (const name of collectionsToCleanup) {
            await cleanupTestCollection(db, name);
        }
        // Close database connection pool to allow Jest to exit gracefully
        await db.close();
    });

    // ─────────────────────────────────────────────────────────────────────────
    // Connection and Initialization
    // ─────────────────────────────────────────────────────────────────────────

    describe('Connection and Initialization', () => {
        it('should connect successfully and verify hasCollection works', async () => {
            const nonExistentCollection = getTestCollectionName('nonexistent');
            const result = await db.hasCollection(nonExistentCollection);
            expect(result).toBe(false);
        });

        it('should list collections without error', async () => {
            const collections = await db.listCollections();
            expect(Array.isArray(collections)).toBe(true);
        });
    });

    // ─────────────────────────────────────────────────────────────────────────
    // Collection Lifecycle
    // ─────────────────────────────────────────────────────────────────────────

    describe('Collection Lifecycle', () => {
        const collectionName = getTestCollectionName('lifecycle');
        const dimension = 1024;

        beforeAll(() => {
            collectionsToCleanup.push(collectionName);
        });

        afterAll(async () => {
            await cleanupTestCollection(db, collectionName);
        });

        it('should create a regular collection', async () => {
            await db.createCollection(collectionName, dimension, 'Test collection for lifecycle tests');

            const exists = await db.hasCollection(collectionName);
            expect(exists).toBe(true);
        });

        it('should list the created collection', async () => {
            const collections = await db.listCollections();
            expect(collections).toContain(collectionName);
        });

        it('should get collection description', async () => {
            const description = await db.getCollectionDescription(collectionName);
            expect(description).toBe('Test collection for lifecycle tests');
        });

        it('should drop collection', async () => {
            await db.dropCollection(collectionName);

            const exists = await db.hasCollection(collectionName);
            expect(exists).toBe(false);
        });
    });

    // ─────────────────────────────────────────────────────────────────────────
    // Hybrid Collection
    // ─────────────────────────────────────────────────────────────────────────

    describe('Hybrid Collection', () => {
        const hybridCollectionName = getTestCollectionName('hybrid');
        const dimension = 1024;

        beforeAll(() => {
            collectionsToCleanup.push(hybridCollectionName);
        });

        afterAll(async () => {
            await cleanupTestCollection(db, hybridCollectionName);
        });

        it('should create a hybrid collection with fulltext index', async () => {
            await db.createHybridCollection(hybridCollectionName, dimension, 'Hybrid test collection');

            const exists = await db.hasCollection(hybridCollectionName);
            expect(exists).toBe(true);
        });

        it('should get hybrid collection description', async () => {
            const description = await db.getCollectionDescription(hybridCollectionName);
            expect(description).toBe('Hybrid test collection');
        });
    });

    // ─────────────────────────────────────────────────────────────────────────
    // Insert and Query Operations
    // ─────────────────────────────────────────────────────────────────────────

    describe('Insert and Query Operations', () => {
        const insertCollectionName = getTestCollectionName('insert');
        const dimension = 1024;

        beforeAll(async () => {
            collectionsToCleanup.push(insertCollectionName);
            await db.createCollection(insertCollectionName, dimension, 'Insert test collection');
        });

        afterAll(async () => {
            await cleanupTestCollection(db, insertCollectionName);
        });

        it('should insert documents', async () => {
            const documents: VectorDocument[] = [
                {
                    id: 'doc1',
                    vector: new Array(dimension).fill(0.1),
                    content: 'function hello() { return "world"; }',
                    relativePath: 'src/hello.ts',
                    startLine: 1,
                    endLine: 3,
                    fileExtension: '.ts',
                    metadata: { language: 'typescript' },
                },
                {
                    id: 'doc2',
                    vector: new Array(dimension).fill(0.2),
                    content: 'def greet(name): return f"Hello, {name}"',
                    relativePath: 'src/greet.py',
                    startLine: 1,
                    endLine: 2,
                    fileExtension: '.py',
                    metadata: { language: 'python' },
                },
            ];

            await db.insert(insertCollectionName, documents);

            // Query to verify insert
            const results = await db.query(insertCollectionName, '', ['id', 'content'], 10);
            expect(results.length).toBe(2);
        });

        it('should query with filter expression', async () => {
            const results = await db.query(
                insertCollectionName,
                'relativePath == "src/hello.ts"',
                ['id', 'content', 'relativePath'],
                10
            );
            expect(results.length).toBe(1);
            expect(results[0].id).toBe('doc1');
        });

        it('should update document with same ID (upsert)', async () => {
            const updatedDoc: VectorDocument = {
                id: 'doc1',
                vector: new Array(dimension).fill(0.3),
                content: 'function hello() { return "updated"; }',
                relativePath: 'src/hello.ts',
                startLine: 1,
                endLine: 3,
                fileExtension: '.ts',
                metadata: { language: 'typescript', updated: true },
            };

            await db.insert(insertCollectionName, [updatedDoc]);

            const results = await db.query(
                insertCollectionName,
                'id == "doc1"',
                ['id', 'content'],
                1
            );
            expect(results.length).toBe(1);
            expect(results[0].content).toContain('updated');
        });

        it('should delete documents', async () => {
            await db.delete(insertCollectionName, ['doc2']);

            const results = await db.query(insertCollectionName, '', ['id'], 10);
            expect(results.length).toBe(1);
            expect(results[0].id).toBe('doc1');
        });
    });

    // ─────────────────────────────────────────────────────────────────────────
    // Vector Search
    // ─────────────────────────────────────────────────────────────────────────

    describe('Vector Search', () => {
        const searchCollectionName = getTestCollectionName('search');
        let dimension: number;

        beforeAll(async () => {
            collectionsToCleanup.push(searchCollectionName);

            // Use real embedding to get correct dimension
            const embedding = createTestEmbedding();
            dimension = await embedding.detectDimension();

            await db.createCollection(searchCollectionName, dimension, 'Search test collection');

            // Insert documents with real embeddings
            const texts = [
                'JavaScript function declaration and expression',
                'Python class definition with methods',
                'TypeScript interface for API response',
            ];

            const embeddings = await embedding.embedBatch(texts);

            const documents: VectorDocument[] = texts.map((text, i) => ({
                id: `search_doc_${i}`,
                vector: embeddings[i].vector,
                content: text,
                relativePath: `src/file${i}.ts`,
                startLine: 1,
                endLine: 5,
                fileExtension: '.ts',
                metadata: { language: 'typescript', index: i },
            }));

            await db.insert(searchCollectionName, documents);
        });

        afterAll(async () => {
            await cleanupTestCollection(db, searchCollectionName);
        });

        it('should perform vector similarity search', async () => {
            const embedding = createTestEmbedding();
            const queryEmbedding = await embedding.embed('function declaration in JavaScript');

            const results = await db.search(searchCollectionName, queryEmbedding.vector, {
                topK: 3,
            });

            expect(results.length).toBeGreaterThan(0);
            expect(results.length).toBeLessThanOrEqual(3);
            // First result should be most similar to JavaScript function
            expect(results[0].document.content).toContain('JavaScript');
            expect(results[0].score).toBeGreaterThan(0);
        });

        it('should respect topK parameter', async () => {
            const embedding = createTestEmbedding();
            const queryEmbedding = await embedding.embed('code definition');

            const results = await db.search(searchCollectionName, queryEmbedding.vector, {
                topK: 2,
            });

            expect(results.length).toBeLessThanOrEqual(2);
        });

        it('should apply filter expression in search', async () => {
            const embedding = createTestEmbedding();
            const queryEmbedding = await embedding.embed('code');

            const results = await db.search(searchCollectionName, queryEmbedding.vector, {
                topK: 10,
                filterExpr: 'relativePath == "src/file0.ts"',
            });

            expect(results.length).toBe(1);
            expect(results[0].document.relativePath).toBe('src/file0.ts');
        });
    });

    // ─────────────────────────────────────────────────────────────────────────
    // Hybrid Search
    // ─────────────────────────────────────────────────────────────────────────

    describe('Hybrid Search', () => {
        const hybridSearchCollectionName = getTestCollectionName('hybridsearch');
        let dimension: number;

        beforeAll(async () => {
            collectionsToCleanup.push(hybridSearchCollectionName);

            const embedding = createTestEmbedding();
            dimension = await embedding.detectDimension();

            await db.createHybridCollection(hybridSearchCollectionName, dimension, 'Hybrid search test');

            // Insert documents with real embeddings
            const texts = [
                'React component with useState hook for state management',
                'Vue.js composition API with reactive data',
                'Angular service with dependency injection pattern',
                'Express middleware for authentication and authorization',
            ];

            const embeddings = await embedding.embedBatch(texts);

            const documents: VectorDocument[] = texts.map((text, i) => ({
                id: `hybrid_doc_${i}`,
                vector: embeddings[i].vector,
                content: text,
                relativePath: `src/component${i}.ts`,
                startLine: 1,
                endLine: 10,
                fileExtension: '.ts',
                metadata: { framework: ['React', 'Vue', 'Angular', 'Express'][i] },
            }));

            await db.insertHybrid(hybridSearchCollectionName, documents);
        });

        afterAll(async () => {
            await cleanupTestCollection(db, hybridSearchCollectionName);
        });

        it('should perform hybrid search with RRF reranking', async () => {
            const embedding = createTestEmbedding();
            const queryEmbedding = await embedding.embed('React state management');

            const results = await db.hybridSearch(
                hybridSearchCollectionName,
                [
                    {
                        data: queryEmbedding.vector,
                        anns_field: 'vector',
                        param: { nprobe: 10 },
                        limit: 4,
                    },
                    {
                        data: 'React useState hook',
                        anns_field: 'sparse_vector',
                        param: { drop_ratio_search: 0.2 },
                        limit: 4,
                    },
                ],
                {
                    rerank: { strategy: 'rrf', params: { k: 60 } },
                    limit: 4,
                }
            );

            expect(results.length).toBeGreaterThan(0);
            // First result should be React related
            expect(results[0].document.content).toContain('React');
            expect(results[0].score).toBeGreaterThan(0);
        });

        it('should apply filter in hybrid search', async () => {
            const embedding = createTestEmbedding();
            const queryEmbedding = await embedding.embed('component');

            const results = await db.hybridSearch(
                hybridSearchCollectionName,
                [
                    {
                        data: queryEmbedding.vector,
                        anns_field: 'vector',
                        param: {},
                        limit: 4,
                    },
                    {
                        data: 'component',
                        anns_field: 'sparse_vector',
                        param: {},
                        limit: 4,
                    },
                ],
                {
                    limit: 4,
                    filterExpr: 'relativePath == "src/component0.ts"',
                }
            );

            expect(results.length).toBe(1);
            expect(results[0].document.relativePath).toBe('src/component0.ts');
        });
    });

    // ─────────────────────────────────────────────────────────────────────────
    // Collection Limit Check
    // ─────────────────────────────────────────────────────────────────────────

    describe('Collection Limit', () => {
        it('should return true for checkCollectionLimit (Hologres has no limit)', async () => {
            const canCreate = await db.checkCollectionLimit();
            expect(canCreate).toBe(true);
        });
    });
});
