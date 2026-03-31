import { HologresVectorDatabase, HologresConfig } from '../../vectordb/hologres-vectordb';
import { VectorDocument } from '../../vectordb/types';

// Mock pg
jest.mock('pg', () => ({
    Pool: jest.fn().mockImplementation(() => ({
        connect: jest.fn().mockResolvedValue({
            query: jest.fn().mockResolvedValue({ rows: [] }),
            release: jest.fn()
        }),
        query: jest.fn().mockResolvedValue({ rows: [], rowCount: 0 })
    }))
}));

describe('HologresVectorDatabase', () => {
    let mockPoolQuery: jest.Mock;
    let mockConnect: jest.Mock;
    
    beforeEach(() => {
        jest.clearAllMocks();
        
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { Pool } = require('pg');
        
        mockPoolQuery = jest.fn().mockResolvedValue({ rows: [], rowCount: 0 });
        mockConnect = jest.fn().mockResolvedValue({
            query: jest.fn().mockResolvedValue({ rows: [] }),
            release: jest.fn()
        });
        
        Pool.mockImplementation(() => ({
            connect: mockConnect,
            query: mockPoolQuery
        }));
    });

    const createConfig = (): HologresConfig => ({
        host: 'localhost',
        port: 80,
        database: 'test_db',
        user: 'test_user',
        password: 'test_pass'
    });

    describe('constructor', () => {
        it('should initialize and connect to database', async () => {
            const config = createConfig();
            const db = new HologresVectorDatabase(config);
            
            // Wait for initialization
            await new Promise(resolve => setTimeout(resolve, 100));
            
            expect(db).toBeDefined();
        });

        it('should use default port if not specified', async () => {
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            const { Pool } = require('pg');
            
            const config = { ...createConfig() };
            delete (config as any).port;
            
            new HologresVectorDatabase(config);
            
            expect(Pool).toHaveBeenCalledWith(expect.objectContaining({
                port: 80
            }));
        });

        it('should configure SSL if enabled', async () => {
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            const { Pool } = require('pg');
            
            const config: HologresConfig = {
                ...createConfig(),
                ssl: true
            };
            
            new HologresVectorDatabase(config);
            
            expect(Pool).toHaveBeenCalledWith(expect.objectContaining({
                ssl: { rejectUnauthorized: false }
            }));
        });
    });

    describe('createCollection', () => {
        it('should create table with correct schema', async () => {
            const config = createConfig();
            const db = new HologresVectorDatabase(config);
            
            // Wait for initialization
            await new Promise(resolve => setTimeout(resolve, 100));
            
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            await db.createCollection('test_collection', 1536, 'Test description');
            
            expect(mockPoolQuery).toHaveBeenCalled();
            consoleSpy.mockRestore();
        });

        it('should reject invalid collection names', async () => {
            const config = createConfig();
            const db = new HologresVectorDatabase(config);
            
            await new Promise(resolve => setTimeout(resolve, 100));
            
            await expect(db.createCollection('invalid-name', 1536)).rejects.toThrow('Invalid table name');
            await expect(db.createCollection('123invalid', 1536)).rejects.toThrow('Invalid table name');
            await expect(db.createCollection('name with spaces', 1536)).rejects.toThrow('Invalid table name');
        });

        it('should accept valid collection names', async () => {
            const config = createConfig();
            const db = new HologresVectorDatabase(config);
            
            await new Promise(resolve => setTimeout(resolve, 100));
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            // These should not throw
            await expect(db.createCollection('valid_name', 1536)).resolves.not.toThrow();
            await expect(db.createCollection('ValidName123', 1536)).resolves.not.toThrow();
            await expect(db.createCollection('_underscore', 1536)).resolves.not.toThrow();
            
            consoleSpy.mockRestore();
        });
    });

    describe('createHybridCollection', () => {
        it('should create table with fulltext index', async () => {
            const config = createConfig();
            const db = new HologresVectorDatabase(config);
            
            await new Promise(resolve => setTimeout(resolve, 100));
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            await db.createHybridCollection('hybrid_collection', 1536, 'Test description');
            
            // Should have created fulltext index
            expect(mockPoolQuery).toHaveBeenCalled();
            consoleSpy.mockRestore();
        });
    });

    describe('dropCollection', () => {
        it('should drop table and remove from meta', async () => {
            const config = createConfig();
            const db = new HologresVectorDatabase(config);
            
            await new Promise(resolve => setTimeout(resolve, 100));
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            await db.dropCollection('test_collection');
            
            expect(mockPoolQuery).toHaveBeenCalled();
            consoleSpy.mockRestore();
        });
    });

    describe('hasCollection', () => {
        it('should return true if collection exists', async () => {
            mockPoolQuery
                .mockResolvedValueOnce({ rows: [], rowCount: 0 }) // ensureMetaTable
                .mockResolvedValueOnce({ rows: [{}], rowCount: 1 }) // meta check
                .mockResolvedValueOnce({ rows: [{}], rowCount: 1 }); // table check
            
            const config = createConfig();
            const db = new HologresVectorDatabase(config);
            
            await new Promise(resolve => setTimeout(resolve, 100));
            
            const result = await db.hasCollection('test_collection');
            
            expect(result).toBe(true);
        });

        it('should return false if collection does not exist in meta', async () => {
            mockPoolQuery
                .mockResolvedValueOnce({ rows: [], rowCount: 0 }) // ensureMetaTable
                .mockResolvedValueOnce({ rows: [], rowCount: 0 }); // meta check returns empty
            
            const config = createConfig();
            const db = new HologresVectorDatabase(config);
            
            await new Promise(resolve => setTimeout(resolve, 100));
            
            const result = await db.hasCollection('test_collection');
            
            expect(result).toBe(false);
        });
    });

    describe('listCollections', () => {
        it('should return list of collection names', async () => {
            mockPoolQuery
                .mockResolvedValueOnce({ rows: [], rowCount: 0 }) // ensureMetaTable
                .mockResolvedValueOnce({ 
                    rows: [
                        { collection_name: 'col1' },
                        { collection_name: 'col2' }
                    ], 
                    rowCount: 2 
                });
            
            const config = createConfig();
            const db = new HologresVectorDatabase(config);
            
            await new Promise(resolve => setTimeout(resolve, 100));
            
            const result = await db.listCollections();
            
            expect(result).toEqual(['col1', 'col2']);
        });
    });

    describe('insert', () => {
        it('should insert documents', async () => {
            const config = createConfig();
            const db = new HologresVectorDatabase(config);
            
            await new Promise(resolve => setTimeout(resolve, 100));
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            const docs: VectorDocument[] = [{
                id: 'doc1',
                vector: [0.1, 0.2, 0.3],
                content: 'test content',
                relativePath: '/test.ts',
                startLine: 1,
                endLine: 10,
                fileExtension: '.ts',
                metadata: {}
            }];
            
            await db.insert('test_collection', docs);
            
            expect(mockPoolQuery).toHaveBeenCalled();
            consoleSpy.mockRestore();
        });

        it('should handle empty documents array', async () => {
            const config = createConfig();
            const db = new HologresVectorDatabase(config);
            
            await new Promise(resolve => setTimeout(resolve, 100));
            
            // Should not throw
            await expect(db.insert('test_collection', [])).resolves.not.toThrow();
        });

        it('should deduplicate documents with same id', async () => {
            const config = createConfig();
            const db = new HologresVectorDatabase(config);
            
            await new Promise(resolve => setTimeout(resolve, 100));
            const consoleSpy = jest.spyOn(console, 'warn').mockImplementation();
            const logSpy = jest.spyOn(console, 'log').mockImplementation();
            
            const docs: VectorDocument[] = [
                {
                    id: 'doc1',
                    vector: [0.1, 0.2, 0.3],
                    content: 'first',
                    relativePath: '/test.ts',
                    startLine: 1,
                    endLine: 10,
                    fileExtension: '.ts',
                    metadata: {}
                },
                {
                    id: 'doc1', // Same id
                    vector: [0.4, 0.5, 0.6],
                    content: 'second',
                    relativePath: '/test.ts',
                    startLine: 1,
                    endLine: 10,
                    fileExtension: '.ts',
                    metadata: {}
                }
            ];
            
            await db.insert('test_collection', docs);
            
            // Should have logged deduplication warning
            expect(consoleSpy).toHaveBeenCalled();
            consoleSpy.mockRestore();
            logSpy.mockRestore();
        });
    });

    describe('insertHybrid', () => {
        it('should insert documents and run VACUUM', async () => {
            const config = createConfig();
            const db = new HologresVectorDatabase(config);
            
            await new Promise(resolve => setTimeout(resolve, 100));
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            const docs: VectorDocument[] = [{
                id: 'doc1',
                vector: [0.1, 0.2, 0.3],
                content: 'test content',
                relativePath: '/test.ts',
                startLine: 1,
                endLine: 10,
                fileExtension: '.ts',
                metadata: {}
            }];
            
            await db.insertHybrid('test_collection', docs);
            
            expect(mockPoolQuery).toHaveBeenCalled();
            consoleSpy.mockRestore();
        });

        it('should handle VACUUM failure gracefully', async () => {
            mockPoolQuery
                .mockResolvedValueOnce({ rows: [], rowCount: 0 }) // ensureMetaTable
                .mockResolvedValueOnce({ rows: [], rowCount: 1 }) // insert
                .mockRejectedValueOnce(new Error('VACUUM failed')); // VACUUM
            
            const config = createConfig();
            const db = new HologresVectorDatabase(config);
            
            await new Promise(resolve => setTimeout(resolve, 100));
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            const warnSpy = jest.spyOn(console, 'warn').mockImplementation();
            
            const docs: VectorDocument[] = [{
                id: 'doc1',
                vector: [0.1],
                content: 'test',
                relativePath: '/test.ts',
                startLine: 1,
                endLine: 1,
                fileExtension: '.ts',
                metadata: {}
            }];
            
            // Should not throw
            await expect(db.insertHybrid('test_collection', docs)).resolves.not.toThrow();
            
            consoleSpy.mockRestore();
            warnSpy.mockRestore();
        });

        it('should fallback to single-row inserts on duplicate key conflict (23505)', async () => {
            const duplicateKeyError = new Error('ON CONFLICT DO UPDATE command cannot affect row a second time');
            (duplicateKeyError as any).code = '23505';
            
            mockPoolQuery
                .mockResolvedValueOnce({ rows: [], rowCount: 0 }) // ensureMetaTable
                .mockRejectedValueOnce(duplicateKeyError) // batch insert fails
                .mockResolvedValueOnce({ rows: [], rowCount: 1 }) // single row insert succeeds
                .mockResolvedValueOnce({ rows: [], rowCount: 0 }); // VACUUM
            
            const config = createConfig();
            const db = new HologresVectorDatabase(config);
            
            await new Promise(resolve => setTimeout(resolve, 100));
            const warnSpy = jest.spyOn(console, 'warn').mockImplementation();
            const logSpy = jest.spyOn(console, 'log').mockImplementation();
            
            const docs: VectorDocument[] = [{
                id: 'doc1',
                vector: [0.1, 0.2, 0.3],
                content: 'test content',
                relativePath: '/test.ts',
                startLine: 1,
                endLine: 10,
                fileExtension: '.ts',
                metadata: {}
            }];
            
            await db.insertHybrid('test_collection', docs);
            
            // Should have logged fallback warning
            expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('falling back to single-row inserts'));
            
            warnSpy.mockRestore();
            logSpy.mockRestore();
        });

        it('should throw error when single-row fallback fails', async () => {
            const duplicateKeyError = new Error('ON CONFLICT DO UPDATE command cannot affect row a second time');
            (duplicateKeyError as any).code = '23505';
            
            mockPoolQuery
                .mockResolvedValueOnce({ rows: [], rowCount: 0 }) // ensureMetaTable
                .mockRejectedValueOnce(duplicateKeyError) // batch insert fails
                .mockRejectedValueOnce(new Error('Single row insert failed')); // single row also fails
            
            const config = createConfig();
            const db = new HologresVectorDatabase(config);
            
            await new Promise(resolve => setTimeout(resolve, 100));
            const warnSpy = jest.spyOn(console, 'warn').mockImplementation();
            const logSpy = jest.spyOn(console, 'log').mockImplementation();
            
            const docs: VectorDocument[] = [{
                id: 'doc1',
                vector: [0.1, 0.2, 0.3],
                content: 'test content',
                relativePath: '/test.ts',
                startLine: 1,
                endLine: 10,
                fileExtension: '.ts',
                metadata: {}
            }];
            
            await expect(db.insertHybrid('test_collection', docs)).rejects.toThrow('documents failed during fallback insert');
            
            warnSpy.mockRestore();
            logSpy.mockRestore();
        });

        it('should rethrow non-duplicate-key errors without fallback', async () => {
            const otherError = new Error('Connection lost');
            
            mockPoolQuery
                .mockResolvedValueOnce({ rows: [], rowCount: 0 }) // ensureMetaTable
                .mockRejectedValueOnce(otherError); // batch insert fails with other error
            
            const config = createConfig();
            const db = new HologresVectorDatabase(config);
            
            await new Promise(resolve => setTimeout(resolve, 100));
            const logSpy = jest.spyOn(console, 'log').mockImplementation();
            
            const docs: VectorDocument[] = [{
                id: 'doc1',
                vector: [0.1, 0.2, 0.3],
                content: 'test content',
                relativePath: '/test.ts',
                startLine: 1,
                endLine: 10,
                fileExtension: '.ts',
                metadata: {}
            }];
            
            await expect(db.insertHybrid('test_collection', docs)).rejects.toThrow('Connection lost');
            
            logSpy.mockRestore();
        });
    });

    describe('delete', () => {
        it('should delete documents by ids', async () => {
            const config = createConfig();
            const db = new HologresVectorDatabase(config);
            
            await new Promise(resolve => setTimeout(resolve, 100));
            
            await db.delete('test_collection', ['id1', 'id2']);
            
            expect(mockPoolQuery).toHaveBeenCalledWith(
                expect.stringContaining('DELETE'),
                [['id1', 'id2']]
            );
        });

        it('should handle empty ids array', async () => {
            const config = createConfig();
            const db = new HologresVectorDatabase(config);
            
            await new Promise(resolve => setTimeout(resolve, 100));
            
            await db.delete('test_collection', []);
            
            // Should not call query for empty ids
        });
    });

    describe('query', () => {
        it('should query with filter', async () => {
            mockPoolQuery
                .mockResolvedValueOnce({ rows: [], rowCount: 0 }) // ensureMetaTable
                .mockResolvedValueOnce({ 
                    rows: [{ id: 'doc1', content: 'test' }], 
                    rowCount: 1 
                });
            
            const config = createConfig();
            const db = new HologresVectorDatabase(config);
            
            await new Promise(resolve => setTimeout(resolve, 100));
            
            const result = await db.query('test_collection', 'name == "test"', ['id', 'content']);
            
            expect(result).toHaveLength(1);
        });
    });

    describe('search', () => {
        it('should perform vector search', async () => {
            mockPoolQuery
                .mockResolvedValueOnce({ rows: [], rowCount: 0 }) // ensureMetaTable
                .mockResolvedValueOnce({ 
                    rows: [{
                        id: 'doc1',
                        content: 'test content',
                        relativePath: '/test.ts',
                        startLine: 1,
                        endLine: 10,
                        fileExtension: '.ts',
                        metadata: '{}',
                        score: 0.95
                    }], 
                    rowCount: 1 
                });
            
            const config = createConfig();
            const db = new HologresVectorDatabase(config);
            
            await new Promise(resolve => setTimeout(resolve, 100));
            
            const result = await db.search('test_collection', [0.1, 0.2, 0.3], { topK: 10 });
            
            expect(result).toHaveLength(1);
            expect(result[0].score).toBe(0.95);
        });

        it('should apply filter if provided', async () => {
            mockPoolQuery
                .mockResolvedValueOnce({ rows: [], rowCount: 0 }) // ensureMetaTable
                .mockResolvedValueOnce({ rows: [], rowCount: 0 });
            
            const config = createConfig();
            const db = new HologresVectorDatabase(config);
            
            await new Promise(resolve => setTimeout(resolve, 100));
            
            await db.search('test_collection', [0.1, 0.2], { 
                topK: 5,
                filterExpr: 'fileExtension == ".ts"'
            });
            
            expect(mockPoolQuery).toHaveBeenCalled();
        });
    });

    describe('hybridSearch', () => {
        it('should perform hybrid search with RRF', async () => {
            mockPoolQuery
                .mockResolvedValueOnce({ rows: [], rowCount: 0 }) // ensureMetaTable
                .mockResolvedValueOnce({ 
                    rows: [{
                        id: 'doc1',
                        content: 'test content',
                        relativePath: '/test.ts',
                        startLine: 1,
                        endLine: 10,
                        fileExtension: '.ts',
                        metadata: '{}',
                        score: 0.9
                    }], 
                    rowCount: 1 
                })
                .mockResolvedValueOnce({ 
                    rows: [{
                        id: 'doc1',
                        content: 'test content',
                        relativePath: '/test.ts',
                        startLine: 1,
                        endLine: 10,
                        fileExtension: '.ts',
                        metadata: '{}',
                        score: 10.5
                    }], 
                    rowCount: 1 
                });
            
            const config = createConfig();
            const db = new HologresVectorDatabase(config);
            
            await new Promise(resolve => setTimeout(resolve, 100));
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            const result = await db.hybridSearch('test_collection', [
                { data: [0.1, 0.2, 0.3], anns_field: 'vector', param: {}, limit: 10 },
                { data: 'search query', anns_field: 'content', param: {}, limit: 10 }
            ], { limit: 10 });
            
            expect(result).toBeDefined();
            consoleSpy.mockRestore();
        });

        it('should handle fulltext search failure gracefully', async () => {
            // Setup: ensureMetaTable, then text search fails (but caught by .catch), then vector search succeeds
            // Note: In the code, textSearchPromise is created BEFORE Promise.all,
            // so the order is: ensureMetaTable -> text search -> vector search
            let queryCallCount = 0;
            mockPoolQuery.mockImplementation(() => {
                queryCallCount++;
                // First call: ensureMetaTable
                if (queryCallCount === 1) {
                    return Promise.resolve({ rows: [], rowCount: 0 });
                }
                // Second call: text search - fails (but will be caught by .catch in the code)
                if (queryCallCount === 2) {
                    return Promise.reject(new Error('Fulltext search failed'));
                }
                // Third call: vector search - succeeds
                return Promise.resolve({ 
                    rows: [{
                        id: 'doc1',
                        content: 'test content',
                        relativePath: '/test.ts',
                        startLine: 1,
                        endLine: 10,
                        fileExtension: '.ts',
                        metadata: '{}',
                        score: 0.9
                    }], 
                    rowCount: 1 
                });
            });
            
            const config = createConfig();
            const db = new HologresVectorDatabase(config);
            
            await new Promise(resolve => setTimeout(resolve, 100));
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            const warnSpy = jest.spyOn(console, 'warn').mockImplementation();
            
            // hybridSearch should handle the error gracefully and return results from vector search
            const result = await db.hybridSearch('test_collection', [
                { data: [0.1, 0.2, 0.3], anns_field: 'vector', param: {}, limit: 10 },
                { data: 'search query', anns_field: 'sparse_vector', param: {}, limit: 10 }
            ], { limit: 10 });
            
            // Should still return results from the successful vector search
            expect(result).toBeDefined();
            expect(Array.isArray(result)).toBe(true);
            expect(result.length).toBe(1); // Only vector search results
            
            // Should have logged a warning about the fulltext search failure
            expect(warnSpy).toHaveBeenCalledWith(
                expect.stringContaining('[HologresDB] Full-text search failed'),
                expect.any(Error)
            );
            
            consoleSpy.mockRestore();
            warnSpy.mockRestore();
        });
    });

    describe('getCollectionDescription', () => {
        it('should return collection description', async () => {
            mockPoolQuery
                .mockResolvedValueOnce({ rows: [], rowCount: 0 }) // ensureMetaTable
                .mockResolvedValueOnce({ 
                    rows: [{ description: 'Test description' }], 
                    rowCount: 1 
                });
            
            const config = createConfig();
            const db = new HologresVectorDatabase(config);
            
            await new Promise(resolve => setTimeout(resolve, 100));
            
            const result = await db.getCollectionDescription('test_collection');
            
            expect(result).toBe('Test description');
        });

        it('should return empty string if collection not found', async () => {
            mockPoolQuery
                .mockResolvedValueOnce({ rows: [], rowCount: 0 }) // ensureMetaTable
                .mockResolvedValueOnce({ rows: [], rowCount: 0 });
            
            const config = createConfig();
            const db = new HologresVectorDatabase(config);
            
            await new Promise(resolve => setTimeout(resolve, 100));
            
            const result = await db.getCollectionDescription('nonexistent');
            
            expect(result).toBe('');
        });
    });

    describe('checkCollectionLimit', () => {
        it('should always return true (no limit)', async () => {
            const config = createConfig();
            const db = new HologresVectorDatabase(config);
            
            await new Promise(resolve => setTimeout(resolve, 100));
            
            const result = await db.checkCollectionLimit();
            
            expect(result).toBe(true);
        });
    });
});
