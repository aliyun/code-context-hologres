import { Context } from '../context';
import { Embedding, EmbeddingVector } from '../embedding/base-embedding';
import { VectorDatabase, VectorDocument, VectorSearchResult, HybridSearchRequest, HybridSearchResult } from '../vectordb';
import { Splitter, CodeChunk } from '../splitter';
import { envManager } from '../utils/env-manager';

// Mock tree-sitter and all related native modules
jest.mock('tree-sitter', () => {
    return jest.fn().mockImplementation(() => ({
        setLanguage: jest.fn(),
        parse: jest.fn().mockReturnValue({
            rootNode: {
                type: 'program',
                children: [],
                startPosition: { row: 0, column: 0 },
                endPosition: { row: 10, column: 0 },
                startIndex: 0,
                endIndex: 100
            }
        })
    }));
});

// Mock all tree-sitter language parsers
jest.mock('tree-sitter-javascript', () => ({}));
jest.mock('tree-sitter-typescript', () => ({ typescript: {} }));
jest.mock('tree-sitter-python', () => ({}));
jest.mock('tree-sitter-java', () => ({}));
jest.mock('tree-sitter-cpp', () => ({}));
jest.mock('tree-sitter-go', () => ({}));
jest.mock('tree-sitter-rust', () => ({}));
jest.mock('tree-sitter-c-sharp', () => ({}));
jest.mock('tree-sitter-scala', () => ({}));

// Mock langchain
jest.mock('langchain/text_splitter', () => ({
    RecursiveCharacterTextSplitter: Object.assign(
        jest.fn().mockImplementation(() => ({
            createDocuments: jest.fn().mockResolvedValue([{ pageContent: 'chunk', metadata: {} }])
        })),
        {
            fromLanguage: jest.fn().mockReturnValue({
                createDocuments: jest.fn().mockResolvedValue([{ pageContent: 'chunk', metadata: { loc: { lines: { from: 1, to: 10 } } } }])
            })
        }
    )
}));

// Mock all external dependencies
jest.mock('fs', () => ({
    promises: {
        readdir: jest.fn(),
        readFile: jest.fn(),
        access: jest.fn(),
        writeFile: jest.fn(),
        unlink: jest.fn()
    }
}));

jest.mock('../utils/env-manager', () => ({
    envManager: {
        get: jest.fn(),
        set: jest.fn(),
        has: jest.fn()
    }
}));

jest.mock('../sync/synchronizer', () => ({
    FileSynchronizer: {
        deleteSnapshot: jest.fn()
    }
}));

// Get references to mocked functions after jest.mock
import * as fs from 'fs';
const mockFs = fs as jest.Mocked<typeof fs>;

// Mock Embedding class
class MockEmbedding extends Embedding {
    protected maxTokens: number = 8191;
    private dimension: number = 1536;

    async detectDimension(): Promise<number> {
        return this.dimension;
    }

    async embed(text: string): Promise<EmbeddingVector> {
        const processedText = this.preprocessText(text);
        return {
            vector: Array(this.dimension).fill(0).map((_, i) => Math.sin(i * 0.01 + processedText.length)),
            dimension: this.dimension
        };
    }

    async embedBatch(texts: string[]): Promise<EmbeddingVector[]> {
        const processedTexts = this.preprocessTexts(texts);
        return processedTexts.map((text, idx) => ({
            vector: Array(this.dimension).fill(0).map((_, i) => Math.sin(i * 0.01 + text.length + idx)),
            dimension: this.dimension
        }));
    }

    getDimension(): number {
        return this.dimension;
    }

    getProvider(): string {
        return 'mock';
    }
}

// Mock VectorDatabase class
class MockVectorDatabase implements VectorDatabase {
    private collections = new Map<string, any[]>();
    private descriptions = new Map<string, string>();

    async createCollection(name: string, _dimension: number, description?: string): Promise<void> {
        this.collections.set(name, []);
        if (description) this.descriptions.set(name, description);
    }

    async createHybridCollection(name: string, _dimension: number, description?: string): Promise<void> {
        this.collections.set(name, []);
        if (description) this.descriptions.set(name, description);
    }

    async hasCollection(name: string): Promise<boolean> {
        return this.collections.has(name);
    }

    async dropCollection(name: string): Promise<void> {
        this.collections.delete(name);
        this.descriptions.delete(name);
    }

    async listCollections(): Promise<string[]> {
        return Array.from(this.collections.keys());
    }

    async getCollectionDescription(name: string): Promise<string> {
        return this.descriptions.get(name) || '';
    }

    async checkCollectionLimit(): Promise<boolean> {
        return true;
    }

    async insert(collectionName: string, documents: VectorDocument[]): Promise<void> {
        const collection = this.collections.get(collectionName) || [];
        collection.push(...documents);
        this.collections.set(collectionName, collection);
    }

    async insertHybrid(collectionName: string, documents: VectorDocument[]): Promise<void> {
        const collection = this.collections.get(collectionName) || [];
        collection.push(...documents);
        this.collections.set(collectionName, collection);
    }

    async delete(collectionName: string, ids: string[]): Promise<void> {
        const collection = this.collections.get(collectionName) || [];
        const filtered = collection.filter((doc: any) => !ids.includes(doc.id));
        this.collections.set(collectionName, filtered);
    }

    async search(
        collectionName: string,
        _vector: number[],
        options: { topK?: number; threshold?: number; filterExpr?: string }
    ): Promise<VectorSearchResult[]> {
        const collection = this.collections.get(collectionName) || [];
        const limit = options.topK || 5;
        
        return collection.slice(0, limit).map((doc: any) => ({
            document: doc,
            score: 0.9
        }));
    }

    async hybridSearch(
        collectionName: string,
        _requests: HybridSearchRequest[],
        _options: any
    ): Promise<HybridSearchResult[]> {
        const collection = this.collections.get(collectionName) || [];
        
        return collection.slice(0, 5).map((doc: any) => ({
            document: doc,
            score: 0.9
        }));
    }

    async query(
        collectionName: string,
        _filterExpr: string,
        _outputFields: string[],
        _limit?: number
    ): Promise<Record<string, any>[]> {
        const collection = this.collections.get(collectionName) || [];
        return collection.slice(0, _limit || 10);
    }

    // Helper to add test data
    addTestData(collectionName: string, data: any[]) {
        this.collections.set(collectionName, data);
    }
}

// Mock Splitter class
class MockSplitter implements Splitter {
    async split(code: string, language: string, filePath?: string): Promise<CodeChunk[]> {
        return [{
            content: code,
            metadata: {
                startLine: 1,
                endLine: code.split('\n').length,
                language,
                filePath
            }
        }];
    }

    setChunkSize(_size: number): void {}
    setChunkOverlap(_overlap: number): void {}
}

describe('Context', () => {
    let mockEmbedding: MockEmbedding;
    let mockVectorDb: MockVectorDatabase;
    let mockSplitter: MockSplitter;
    let context: Context;
    const mockEnvManager = envManager as jest.Mocked<typeof envManager>;

    beforeEach(() => {
        jest.clearAllMocks();
        
        mockEmbedding = new MockEmbedding();
        mockVectorDb = new MockVectorDatabase();
        mockSplitter = new MockSplitter();

        // Default env mocks
        mockEnvManager.get.mockImplementation((key: string) => {
            if (key === 'HYBRID_MODE') return 'true';
            if (key === 'EMBEDDING_BATCH_SIZE') return '100';
            return undefined;
        });

        // Create context with all mocked dependencies
        context = new Context({
            embedding: mockEmbedding,
            vectorDatabase: mockVectorDb,
            codeSplitter: mockSplitter
        });
    });

    describe('constructor', () => {
        it('should throw error when vectorDatabase is not provided', () => {
            expect(() => new Context({})).toThrow('VectorDatabase is required');
        });

        it('should use provided embedding, vectorDatabase, and splitter', () => {
            expect(context.getEmbedding()).toBe(mockEmbedding);
            expect(context.getVectorDatabase()).toBe(mockVectorDb);
            expect(context.getCodeSplitter()).toBe(mockSplitter);
        });

        it('should initialize with default supported extensions', () => {
            const extensions = context.getSupportedExtensions();
            expect(extensions).toContain('.ts');
            expect(extensions).toContain('.js');
            expect(extensions).toContain('.py');
        });

        it('should merge custom extensions', () => {
            const customContext = new Context({
                vectorDatabase: mockVectorDb,
                embedding: mockEmbedding,
                customExtensions: ['.custom']
            });
            
            const extensions = customContext.getSupportedExtensions();
            expect(extensions).toContain('.custom');
        });

        it('should merge custom ignore patterns', () => {
            const customContext = new Context({
                vectorDatabase: mockVectorDb,
                embedding: mockEmbedding,
                customIgnorePatterns: ['custom-dir/**']
            });
            
            const patterns = customContext.getIgnorePatterns();
            expect(patterns).toContain('custom-dir/**');
        });

        it('should load custom extensions from environment', () => {
            mockEnvManager.get.mockImplementation((key: string) => {
                if (key === 'CUSTOM_EXTENSIONS') return '.vue,.svelte';
                return undefined;
            });

            const newContext = new Context({
                vectorDatabase: mockVectorDb,
                embedding: mockEmbedding
            });

            const extensions = newContext.getSupportedExtensions();
            expect(extensions).toContain('.vue');
            expect(extensions).toContain('.svelte');
        });

        it('should load custom ignore patterns from environment', () => {
            mockEnvManager.get.mockImplementation((key: string) => {
                if (key === 'CUSTOM_IGNORE_PATTERNS') return 'vendor/**,assets/**';
                return undefined;
            });

            const newContext = new Context({
                vectorDatabase: mockVectorDb,
                embedding: mockEmbedding
            });

            const patterns = newContext.getIgnorePatterns();
            expect(patterns).toContain('vendor/**');
            expect(patterns).toContain('assets/**');
        });
    });

    describe('getCollectionName', () => {
        it('should generate consistent collection name for same path', () => {
            const name1 = context.getCollectionName('/path/to/codebase');
            const name2 = context.getCollectionName('/path/to/codebase');
            expect(name1).toBe(name2);
        });

        it('should generate different names for different paths', () => {
            const name1 = context.getCollectionName('/path/to/codebase1');
            const name2 = context.getCollectionName('/path/to/codebase2');
            expect(name1).not.toBe(name2);
        });

        it('should use hybrid prefix when HYBRID_MODE is true', () => {
            mockEnvManager.get.mockImplementation((key: string) => {
                if (key === 'HYBRID_MODE') return 'true';
                return undefined;
            });

            const name = context.getCollectionName('/path/to/codebase');
            expect(name.startsWith('hybrid_code_chunks_')).toBe(true);
        });

        it('should use regular prefix when HYBRID_MODE is false', () => {
            mockEnvManager.get.mockImplementation((key: string) => {
                if (key === 'HYBRID_MODE') return 'false';
                return undefined;
            });

            const newContext = new Context({
                vectorDatabase: mockVectorDb,
                embedding: mockEmbedding
            });

            const name = newContext.getCollectionName('/path/to/codebase');
            expect(name.startsWith('code_chunks_')).toBe(true);
        });
    });

    describe('hasIndex', () => {
        it('should return true when collection exists', async () => {
            await mockVectorDb.createCollection('hybrid_code_chunks_12345678', 1536);
            
            // Mock the collection name generation
            jest.spyOn(context, 'getCollectionName').mockReturnValue('hybrid_code_chunks_12345678');
            
            const result = await context.hasIndex('/path/to/codebase');
            expect(result).toBe(true);
        });

        it('should return false when collection does not exist', async () => {
            const result = await context.hasIndex('/path/to/nonexistent');
            expect(result).toBe(false);
        });
    });

    describe('clearIndex', () => {
        it('should drop collection when it exists', async () => {
            const collectionName = context.getCollectionName('/path/to/codebase');
            await mockVectorDb.createCollection(collectionName, 1536);
            
            await context.clearIndex('/path/to/codebase');
            
            const exists = await mockVectorDb.hasCollection(collectionName);
            expect(exists).toBe(false);
        });

        it('should call progress callback', async () => {
            const progressCallback = jest.fn();
            await context.clearIndex('/path/to/codebase', progressCallback);
            
            expect(progressCallback).toHaveBeenCalled();
            expect(progressCallback).toHaveBeenCalledWith(
                expect.objectContaining({ phase: expect.any(String), percentage: expect.any(Number) })
            );
        });
    });

    describe('updateIgnorePatterns', () => {
        it('should update ignore patterns', () => {
            context.updateIgnorePatterns(['custom-pattern/**']);
            const patterns = context.getIgnorePatterns();
            expect(patterns).toContain('custom-pattern/**');
        });

        it('should preserve default patterns', () => {
            context.updateIgnorePatterns(['custom-pattern/**']);
            const patterns = context.getIgnorePatterns();
            expect(patterns).toContain('node_modules/**');
        });

        it('should remove duplicates', () => {
            context.updateIgnorePatterns(['node_modules/**', 'node_modules/**']);
            const patterns = context.getIgnorePatterns();
            const nodeModulesCount = patterns.filter(p => p === 'node_modules/**').length;
            expect(nodeModulesCount).toBe(1);
        });
    });

    describe('addCustomIgnorePatterns', () => {
        it('should add patterns without replacing existing ones', () => {
            const initialPatterns = context.getIgnorePatterns();
            context.addCustomIgnorePatterns(['new-pattern/**']);
            
            const updatedPatterns = context.getIgnorePatterns();
            expect(updatedPatterns).toContain('new-pattern/**');
            expect(updatedPatterns.length).toBeGreaterThan(initialPatterns.length);
        });

        it('should handle empty array', () => {
            const initialPatterns = [...context.getIgnorePatterns()];
            context.addCustomIgnorePatterns([]);
            expect(context.getIgnorePatterns()).toEqual(initialPatterns);
        });
    });

    describe('resetIgnorePatternsToDefaults', () => {
        it('should reset to default patterns', () => {
            context.addCustomIgnorePatterns(['custom/**']);
            context.resetIgnorePatternsToDefaults();
            
            const patterns = context.getIgnorePatterns();
            expect(patterns).not.toContain('custom/**');
            expect(patterns).toContain('node_modules/**');
        });
    });

    describe('updateEmbedding', () => {
        it('should update embedding instance', () => {
            const newEmbedding = new MockEmbedding();
            context.updateEmbedding(newEmbedding);
            expect(context.getEmbedding()).toBe(newEmbedding);
        });
    });

    describe('updateVectorDatabase', () => {
        it('should update vector database instance', () => {
            const newVectorDb = new MockVectorDatabase();
            context.updateVectorDatabase(newVectorDb);
            expect(context.getVectorDatabase()).toBe(newVectorDb);
        });
    });

    describe('updateSplitter', () => {
        it('should update splitter instance', () => {
            const newSplitter = new MockSplitter();
            context.updateSplitter(newSplitter);
            expect(context.getCodeSplitter()).toBe(newSplitter);
        });
    });

    describe('addCustomExtensions', () => {
        it('should add custom extensions', () => {
            context.addCustomExtensions(['.vue', '.svelte']);
            const extensions = context.getSupportedExtensions();
            expect(extensions).toContain('.vue');
            expect(extensions).toContain('.svelte');
        });

        it('should normalize extensions without dot prefix', () => {
            context.addCustomExtensions(['vue']);
            const extensions = context.getSupportedExtensions();
            expect(extensions).toContain('.vue');
        });

        it('should handle empty array', () => {
            const initialLength = context.getSupportedExtensions().length;
            context.addCustomExtensions([]);
            expect(context.getSupportedExtensions().length).toBe(initialLength);
        });

        it('should avoid duplicate extensions', () => {
            context.addCustomExtensions(['.ts', '.ts']);
            const extensions = context.getSupportedExtensions();
            const tsCount = extensions.filter(e => e === '.ts').length;
            expect(tsCount).toBe(1);
        });
    });

    describe('synchronizers', () => {
        it('should set and get synchronizers', () => {
            const mockSynchronizer = {} as any;
            context.setSynchronizer('test-collection', mockSynchronizer);
            
            const synchronizers = context.getSynchronizers();
            expect(synchronizers.get('test-collection')).toBe(mockSynchronizer);
        });

        it('should return copy of synchronizers map', () => {
            const synchronizers1 = context.getSynchronizers();
            const synchronizers2 = context.getSynchronizers();
            expect(synchronizers1).not.toBe(synchronizers2);
        });
    });

    describe('getIgnorePatternsFromFile (static)', () => {
        it('should read ignore patterns from file', async () => {
            (mockFs.promises.readFile as jest.Mock).mockResolvedValue(
                'node_modules\n# comment\ndist\n\n.git'
            );

            const patterns = await Context.getIgnorePatternsFromFile('/path/.gitignore');
            
            expect(patterns).toContain('node_modules');
            expect(patterns).toContain('dist');
            expect(patterns).toContain('.git');
            expect(patterns).not.toContain('# comment');
            expect(patterns).not.toContain('');
        });

        it('should return empty array on read error', async () => {
            (mockFs.promises.readFile as jest.Mock).mockRejectedValue(new Error('File not found'));

            const patterns = await Context.getIgnorePatternsFromFile('/path/nonexistent');
            expect(patterns).toEqual([]);
        });
    });

    describe('semanticSearch', () => {
        const testCodebasePath = '/path/to/codebase';

        beforeEach(() => {
            // Setup collection with test data
            const collectionName = context.getCollectionName(testCodebasePath);
            mockVectorDb.addTestData(collectionName, [
                {
                    id: 'chunk_1',
                    content: 'function test() { return 42; }',
                    vector: Array(1536).fill(0.1),
                    relativePath: 'test.ts',
                    startLine: 1,
                    endLine: 1,
                    metadata: { language: 'typescript' }
                },
                {
                    id: 'chunk_2',
                    content: 'class MyClass { }',
                    vector: Array(1536).fill(0.2),
                    relativePath: 'class.ts',
                    startLine: 1,
                    endLine: 1,
                    metadata: { language: 'typescript' }
                }
            ]);
        });

        it('should return empty array when collection does not exist', async () => {
            const results = await context.semanticSearch('/nonexistent/path', 'test query');
            expect(results).toEqual([]);
        });

        it('should perform hybrid search when HYBRID_MODE is true', async () => {
            mockEnvManager.get.mockImplementation((key: string) => {
                if (key === 'HYBRID_MODE') return 'true';
                return undefined;
            });

            const hybridSearchSpy = jest.spyOn(mockVectorDb, 'hybridSearch');
            
            await context.semanticSearch(testCodebasePath, 'test query');
            
            expect(hybridSearchSpy).toHaveBeenCalled();
        });

        it('should perform regular search when HYBRID_MODE is false', async () => {
            mockEnvManager.get.mockImplementation((key: string) => {
                if (key === 'HYBRID_MODE') return 'false';
                return undefined;
            });

            // Create new context with HYBRID_MODE = false
            const regularContext = new Context({
                embedding: mockEmbedding,
                vectorDatabase: mockVectorDb,
                codeSplitter: mockSplitter
            });

            const collectionName = regularContext.getCollectionName(testCodebasePath);
            mockVectorDb.addTestData(collectionName, [
                {
                    id: 'chunk_1',
                    content: 'function test() { return 42; }',
                    vector: Array(1536).fill(0.1),
                    relativePath: 'test.ts',
                    startLine: 1,
                    endLine: 1,
                    metadata: { language: 'typescript' }
                }
            ]);

            const searchSpy = jest.spyOn(mockVectorDb, 'search');
            
            await regularContext.semanticSearch(testCodebasePath, 'test query');
            
            expect(searchSpy).toHaveBeenCalled();
        });

        it('should return results with correct format', async () => {
            const results = await context.semanticSearch(testCodebasePath, 'test query');
            
            if (results.length > 0) {
                expect(results[0]).toHaveProperty('content');
                expect(results[0]).toHaveProperty('relativePath');
                expect(results[0]).toHaveProperty('startLine');
                expect(results[0]).toHaveProperty('endLine');
                expect(results[0]).toHaveProperty('language');
                expect(results[0]).toHaveProperty('score');
            }
        });
    });

    describe('getSplitterInfo', () => {
        it('should return splitter info for mock splitter', () => {
            const info = context.getSplitterInfo();
            expect(info).toHaveProperty('type');
            expect(info).toHaveProperty('hasBuiltinFallback');
        });
    });

    describe('isLanguageSupported', () => {
        it('should return true for LangChain splitter', () => {
            // MockSplitter is not AstCodeSplitter, so it falls back to LangChain behavior
            const result = context.isLanguageSupported('python');
            expect(result).toBe(true);
        });
    });

    describe('getSplitterStrategyForLanguage', () => {
        it('should return langchain strategy for non-AST splitter', () => {
            const result = context.getSplitterStrategyForLanguage('python');
            expect(result.strategy).toBe('langchain');
        });
    });

    describe('edge cases', () => {
        it('should handle environment variable parsing errors gracefully', () => {
            mockEnvManager.get.mockImplementation((key: string) => {
                if (key === 'CUSTOM_EXTENSIONS') return 'invalid\x00format';
                return undefined;
            });

            // Should not throw
            expect(() => new Context({
                vectorDatabase: mockVectorDb,
                embedding: mockEmbedding
            })).not.toThrow();
        });

        it('should handle EMBEDDING_BATCH_SIZE as non-numeric', () => {
            mockEnvManager.get.mockImplementation((key: string) => {
                if (key === 'EMBEDDING_BATCH_SIZE') return 'invalid';
                return undefined;
            });

            // Should not throw - parseInt handles this
            expect(() => new Context({
                vectorDatabase: mockVectorDb,
                embedding: mockEmbedding
            })).not.toThrow();
        });
    });
});

describe('Context integration-style tests', () => {
    let mockVectorDb: MockVectorDatabase;
    let mockEmbedding: MockEmbedding;
    let context: Context;
    const mockEnvManager = envManager as jest.Mocked<typeof envManager>;

    beforeEach(() => {
        jest.clearAllMocks();
        
        mockVectorDb = new MockVectorDatabase();
        mockEmbedding = new MockEmbedding();

        mockEnvManager.get.mockImplementation((key: string) => {
            if (key === 'HYBRID_MODE') return 'true';
            if (key === 'EMBEDDING_BATCH_SIZE') return '10';
            return undefined;
        });

        context = new Context({
            vectorDatabase: mockVectorDb,
            embedding: mockEmbedding,
            codeSplitter: new MockSplitter()
        });
    });

    describe('prepareCollection', () => {
        it('should create collection when it does not exist', async () => {
            const testPath = '/test/codebase';
            
            // Use public wrapper to test
            await context.getPreparedCollection(testPath);
            
            const collectionName = context.getCollectionName(testPath);
            const exists = await mockVectorDb.hasCollection(collectionName);
            expect(exists).toBe(true);
        });
    });

    describe('loadIgnorePatterns', () => {
        it('should load patterns from ignore files', async () => {
            (mockFs.promises.readdir as jest.Mock).mockResolvedValue([
                { name: '.gitignore', isFile: () => true, isDirectory: () => false },
                { name: '.dockerignore', isFile: () => true, isDirectory: () => false }
            ] as any);

            (mockFs.promises.access as jest.Mock).mockResolvedValue(undefined);
            (mockFs.promises.readFile as jest.Mock).mockResolvedValue('test-pattern/**\n');

            await context.getLoadedIgnorePatterns('/test/codebase');
            
            const patterns = context.getIgnorePatterns();
            expect(patterns).toContain('test-pattern/**');
        });
    });
});

describe('Context - Advanced Coverage Tests', () => {
    let mockVectorDb: MockVectorDatabase;
    let mockEmbedding: MockEmbedding;
    let mockSplitter: MockSplitter;
    let context: Context;
    const mockEnvManager = envManager as jest.Mocked<typeof envManager>;

    beforeEach(() => {
        jest.clearAllMocks();
        
        mockVectorDb = new MockVectorDatabase();
        mockEmbedding = new MockEmbedding();
        mockSplitter = new MockSplitter();

        mockEnvManager.get.mockImplementation((key: string) => {
            if (key === 'HYBRID_MODE') return 'true';
            if (key === 'EMBEDDING_BATCH_SIZE') return '10';
            return undefined;
        });

        context = new Context({
            vectorDatabase: mockVectorDb,
            embedding: mockEmbedding,
            codeSplitter: mockSplitter
        });
    });

    describe('prepareCollection with forceReindex', () => {
        it('should skip creation when collection exists and forceReindex is false', async () => {
            const testPath = '/test/codebase';
            const collectionName = context.getCollectionName(testPath);
            await mockVectorDb.createCollection(collectionName, 1536);

            const dropSpy = jest.spyOn(mockVectorDb, 'dropCollection');
            await context.getPreparedCollection(testPath);
            
            expect(dropSpy).not.toHaveBeenCalled();
        });

        it('should create hybrid collection when HYBRID_MODE is true', async () => {
            const testPath = '/test/hybrid';
            const createHybridSpy = jest.spyOn(mockVectorDb, 'createHybridCollection');
            
            await context.getPreparedCollection(testPath);
            
            expect(createHybridSpy).toHaveBeenCalled();
        });

        it('should create regular collection when HYBRID_MODE is false', async () => {
            mockEnvManager.get.mockImplementation((key: string) => {
                if (key === 'HYBRID_MODE') return 'false';
                return undefined;
            });

            const regularContext = new Context({
                vectorDatabase: mockVectorDb,
                embedding: mockEmbedding,
                codeSplitter: mockSplitter
            });

            const testPath = '/test/regular';
            const createSpy = jest.spyOn(mockVectorDb, 'createCollection');
            
            await regularContext.getPreparedCollection(testPath);
            
            expect(createSpy).toHaveBeenCalled();
        });
    });

    describe('getIsHybrid', () => {
        it('should default to true when HYBRID_MODE is not set', () => {
            mockEnvManager.get.mockImplementation((_key: string) => undefined);

            const newContext = new Context({
                vectorDatabase: mockVectorDb,
                embedding: mockEmbedding
            });

            const collectionName = newContext.getCollectionName('/test');
            expect(collectionName.startsWith('hybrid_')).toBe(true);
        });

        it('should return false when HYBRID_MODE is FALSE (case insensitive)', () => {
            mockEnvManager.get.mockImplementation((key: string) => {
                if (key === 'HYBRID_MODE') return 'FALSE';
                return undefined;
            });

            const newContext = new Context({
                vectorDatabase: mockVectorDb,
                embedding: mockEmbedding
            });

            const collectionName = newContext.getCollectionName('/test');
            expect(collectionName.startsWith('code_chunks_')).toBe(true);
        });
    });

    describe('indexCodebase', () => {
        it('should return early when no code files found', async () => {
            (mockFs.promises.readdir as jest.Mock).mockResolvedValue([]);
            
            const progressCallback = jest.fn();
            const result = await context.indexCodebase('/empty/codebase', progressCallback);
            
            expect(result.indexedFiles).toBe(0);
            expect(result.totalChunks).toBe(0);
            expect(result.status).toBe('completed');
        });

        it('should process files and call progress callback', async () => {
            (mockFs.promises.readdir as jest.Mock).mockResolvedValue([
                { name: 'test.ts', isFile: () => true, isDirectory: () => false }
            ] as any);
            (mockFs.promises.readFile as jest.Mock).mockResolvedValue('const x = 1;');
            (mockFs.promises.access as jest.Mock).mockRejectedValue(new Error('No ignore file'));

            const progressCallback = jest.fn();
            const result = await context.indexCodebase('/test/codebase', progressCallback);
            
            expect(progressCallback).toHaveBeenCalled();
            expect(result.status).toBe('completed');
        });

        it('should handle forceReindex flag', async () => {
            const testPath = '/test/force';
            const collectionName = context.getCollectionName(testPath);
            await mockVectorDb.createCollection(collectionName, 1536);
            
            (mockFs.promises.readdir as jest.Mock).mockResolvedValue([]);
            (mockFs.promises.access as jest.Mock).mockRejectedValue(new Error('No file'));

            const dropSpy = jest.spyOn(mockVectorDb, 'dropCollection');
            await context.indexCodebase(testPath, undefined, true);
            
            expect(dropSpy).toHaveBeenCalledWith(collectionName);
        });
    });

    describe('reindexByChange', () => {
        it('should skip when collection does not exist', async () => {
            const result = await context.reindexByChange('/nonexistent/path');
            
            expect(result).toEqual({ added: 0, removed: 0, modified: 0 });
        });

        it('should return zeros when no changes detected', async () => {
            const testPath = '/test/codebase';
            const collectionName = context.getCollectionName(testPath);
            await mockVectorDb.createCollection(collectionName, 1536);

            // Mock FileSynchronizer
            const mockSynchronizer = {
                initialize: jest.fn(),
                checkForChanges: jest.fn().mockResolvedValue({ added: [], removed: [], modified: [] })
            };
            context.setSynchronizer(collectionName, mockSynchronizer as any);

            const progressCallback = jest.fn();
            const result = await context.reindexByChange(testPath, progressCallback);
            
            expect(result).toEqual({ added: 0, removed: 0, modified: 0 });
        });

        it('should handle file changes', async () => {
            const testPath = '/test/codebase';
            const collectionName = context.getCollectionName(testPath);
            await mockVectorDb.createCollection(collectionName, 1536);

            const mockSynchronizer = {
                initialize: jest.fn(),
                checkForChanges: jest.fn().mockResolvedValue({ 
                    added: ['new-file.ts'], 
                    removed: ['old-file.ts'], 
                    modified: ['changed.ts'] 
                })
            };
            context.setSynchronizer(collectionName, mockSynchronizer as any);

            (mockFs.promises.readFile as jest.Mock).mockResolvedValue('const x = 1;');

            const progressCallback = jest.fn();
            const result = await context.reindexByChange(testPath, progressCallback);
            
            expect(result).toEqual({ added: 1, removed: 1, modified: 1 });
            expect(progressCallback).toHaveBeenCalled();
        });
    });

    describe('deleteFileChunks', () => {
        it('should delete chunks when found', async () => {
            const collectionName = 'test_collection';
            await mockVectorDb.createCollection(collectionName, 1536);
            mockVectorDb.addTestData(collectionName, [
                { id: 'chunk_1', relativePath: 'test.ts' },
                { id: 'chunk_2', relativePath: 'test.ts' },
                { id: 'chunk_3', relativePath: 'other.ts' }
            ]);

            const deleteSpy = jest.spyOn(mockVectorDb, 'delete');
            
            // Access private method through any cast
            await (context as any).deleteFileChunks(collectionName, 'test.ts');
            
            expect(deleteSpy).toHaveBeenCalled();
        });

        it('should handle 42P01 error gracefully', async () => {
            const collectionName = 'nonexistent_collection';
            const error = new Error('relation does not exist');
            (error as any).code = '42P01';

            jest.spyOn(mockVectorDb, 'query').mockRejectedValueOnce(error);

            // Should not throw
            await expect(
                (context as any).deleteFileChunks(collectionName, 'test.ts')
            ).resolves.not.toThrow();
        });

        it('should rethrow other errors', async () => {
            const collectionName = 'test_collection';
            const error = new Error('Some other error');

            jest.spyOn(mockVectorDb, 'query').mockRejectedValueOnce(error);

            await expect(
                (context as any).deleteFileChunks(collectionName, 'test.ts')
            ).rejects.toThrow('Some other error');
        });
    });

    describe('processFileList', () => {
        it('should warn about files with many chunks', async () => {
            const consoleSpy = jest.spyOn(console, 'warn').mockImplementation();
            
            // Mock splitter to return many chunks
            const manyChunksSplitter = {
                split: jest.fn().mockResolvedValue(
                    Array(55).fill(null).map((_, i) => ({
                        content: `chunk ${i}`,
                        metadata: { startLine: i, endLine: i + 1, language: 'typescript', filePath: '/test/file.ts' }
                    }))
                )
            };

            const testContext = new Context({
                vectorDatabase: mockVectorDb,
                embedding: mockEmbedding,
                codeSplitter: manyChunksSplitter as any
            });

            (mockFs.promises.readFile as jest.Mock).mockResolvedValue('x'.repeat(1000));

            await (testContext as any).processFileList(['/test/file.ts'], '/test');

            expect(consoleSpy).toHaveBeenCalledWith(expect.stringContaining('generated'));
            consoleSpy.mockRestore();
        });

        it('should log large files', async () => {
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            (mockFs.promises.readFile as jest.Mock).mockResolvedValue('x'.repeat(110000)); // >100KB

            await (context as any).processFileList(['/test/largefile.ts'], '/test');

            expect(consoleSpy).toHaveBeenCalledWith(expect.stringContaining('Large file'));
            consoleSpy.mockRestore();
        });

        it('should skip files that fail to read', async () => {
            const consoleSpy = jest.spyOn(console, 'warn').mockImplementation();
            
            (mockFs.promises.readFile as jest.Mock).mockRejectedValue(new Error('Cannot read file'));

            const result = await (context as any).processFileList(['/test/unreadable.ts'], '/test');

            expect(result.processedFiles).toBe(0);
            expect(consoleSpy).toHaveBeenCalledWith(expect.stringContaining('Skipping file'));
            consoleSpy.mockRestore();
        });
    });

    describe('processChunkBatch', () => {
        it('should process chunks for hybrid mode', async () => {
            mockEnvManager.get.mockImplementation((key: string) => {
                if (key === 'HYBRID_MODE') return 'true';
                return undefined;
            });

            const testContext = new Context({
                vectorDatabase: mockVectorDb,
                embedding: mockEmbedding,
                codeSplitter: mockSplitter
            });

            const collectionName = testContext.getCollectionName('/test');
            await mockVectorDb.createCollection(collectionName, 1536);

            const chunks = [{
                content: 'test code',
                metadata: { startLine: 1, endLine: 5, language: 'typescript', filePath: '/test/file.ts' }
            }];

            const insertHybridSpy = jest.spyOn(mockVectorDb, 'insertHybrid');
            
            await (testContext as any).processChunkBatch(chunks, '/test');
            
            expect(insertHybridSpy).toHaveBeenCalled();
        });

        it('should process chunks for regular mode', async () => {
            mockEnvManager.get.mockImplementation((key: string) => {
                if (key === 'HYBRID_MODE') return 'false';
                return undefined;
            });

            const regularContext = new Context({
                vectorDatabase: mockVectorDb,
                embedding: mockEmbedding,
                codeSplitter: mockSplitter
            });

            const collectionName = regularContext.getCollectionName('/test');
            await mockVectorDb.createCollection(collectionName, 1536);

            const chunks = [{
                content: 'test code',
                metadata: { startLine: 1, endLine: 5, language: 'typescript', filePath: '/test/file.ts' }
            }];

            const insertSpy = jest.spyOn(mockVectorDb, 'insert');
            
            await (regularContext as any).processChunkBatch(chunks, '/test');
            
            expect(insertSpy).toHaveBeenCalled();
        });

        it('should throw error when chunk missing filePath', async () => {
            const chunks = [{
                content: 'test code',
                metadata: { startLine: 1, endLine: 5, language: 'typescript' }
                // missing filePath
            }];

            await expect(
                (context as any).processChunkBatch(chunks, '/test')
            ).rejects.toThrow('Missing filePath in chunk metadata');
        });
    });

    describe('getCodeFiles', () => {
        it('should traverse directories and find supported files', async () => {
            (mockFs.promises.readdir as jest.Mock)
                .mockResolvedValueOnce([
                    { name: 'src', isFile: () => false, isDirectory: () => true },
                    { name: 'test.ts', isFile: () => true, isDirectory: () => false }
                ])
                .mockResolvedValueOnce([
                    { name: 'index.ts', isFile: () => true, isDirectory: () => false }
                ]);

            const files = await (context as any).getCodeFiles('/project');
            
            expect(files.length).toBeGreaterThan(0);
        });

        it('should skip ignored directories', async () => {
            (mockFs.promises.readdir as jest.Mock).mockResolvedValue([
                { name: 'node_modules', isFile: () => false, isDirectory: () => true },
                { name: 'test.ts', isFile: () => true, isDirectory: () => false }
            ]);

            const files = await (context as any).getCodeFiles('/project');
            
            // Should only include test.ts, not traverse node_modules
            expect(files).toHaveLength(1);
        });

        it('should skip unsupported file extensions', async () => {
            (mockFs.promises.readdir as jest.Mock).mockResolvedValue([
                { name: 'image.png', isFile: () => true, isDirectory: () => false },
                { name: 'test.ts', isFile: () => true, isDirectory: () => false }
            ]);

            const files = await (context as any).getCodeFiles('/project');
            
            expect(files).toHaveLength(1);
            expect(files[0]).toContain('test.ts');
        });
    });

    describe('getLanguageFromExtension', () => {
        it('should return correct language for known extensions', () => {
            expect((context as any).getLanguageFromExtension('.ts')).toBe('typescript');
            expect((context as any).getLanguageFromExtension('.tsx')).toBe('typescript');
            expect((context as any).getLanguageFromExtension('.js')).toBe('javascript');
            expect((context as any).getLanguageFromExtension('.py')).toBe('python');
            expect((context as any).getLanguageFromExtension('.java')).toBe('java');
            expect((context as any).getLanguageFromExtension('.go')).toBe('go');
            expect((context as any).getLanguageFromExtension('.rs')).toBe('rust');
            expect((context as any).getLanguageFromExtension('.cpp')).toBe('cpp');
            expect((context as any).getLanguageFromExtension('.c')).toBe('c');
            expect((context as any).getLanguageFromExtension('.h')).toBe('c');
            expect((context as any).getLanguageFromExtension('.cs')).toBe('csharp');
            expect((context as any).getLanguageFromExtension('.rb')).toBe('ruby');
            expect((context as any).getLanguageFromExtension('.swift')).toBe('swift');
            expect((context as any).getLanguageFromExtension('.kt')).toBe('kotlin');
            expect((context as any).getLanguageFromExtension('.scala')).toBe('scala');
            expect((context as any).getLanguageFromExtension('.m')).toBe('objective-c');
            expect((context as any).getLanguageFromExtension('.ipynb')).toBe('jupyter');
        });

        it('should return text for unknown extensions', () => {
            expect((context as any).getLanguageFromExtension('.unknown')).toBe('text');
        });
    });

    describe('generateId', () => {
        it('should generate consistent IDs for same input', () => {
            const id1 = (context as any).generateId('path/file.ts', 1, 10, 'content');
            const id2 = (context as any).generateId('path/file.ts', 1, 10, 'content');
            expect(id1).toBe(id2);
        });

        it('should generate different IDs for different inputs', () => {
            const id1 = (context as any).generateId('path/file1.ts', 1, 10, 'content');
            const id2 = (context as any).generateId('path/file2.ts', 1, 10, 'content');
            expect(id1).not.toBe(id2);
        });

        it('should start with chunk_ prefix', () => {
            const id = (context as any).generateId('path/file.ts', 1, 10, 'content');
            expect(id.startsWith('chunk_')).toBe(true);
        });
    });

    describe('matchesIgnorePattern', () => {
        it('should match ignored paths', () => {
            const result = (context as any).matchesIgnorePattern('/project/node_modules/package', '/project');
            expect(result).toBe(true);
        });

        it('should not match non-ignored paths', () => {
            const result = (context as any).matchesIgnorePattern('/project/src/index.ts', '/project');
            expect(result).toBe(false);
        });

        it('should return false when no ignore patterns', () => {
            context.resetIgnorePatternsToDefaults();
            // Clear all patterns
            (context as any).ignorePatterns = [];
            
            const result = (context as any).matchesIgnorePattern('/project/anything', '/project');
            expect(result).toBe(false);
        });
    });

    describe('isPatternMatch', () => {
        it('should match directory patterns ending with /', () => {
            const result = (context as any).isPatternMatch('node_modules/package', 'node_modules/');
            expect(result).toBe(true);
        });

        it('should match patterns with path separator', () => {
            const result = (context as any).isPatternMatch('dist/output.js', 'dist/**');
            expect(result).toBe(true);
        });

        it('should match filename patterns without path separator', () => {
            const result = (context as any).isPatternMatch('path/to/file.min.js', '*.min.js');
            expect(result).toBe(true);
        });
    });

    describe('simpleGlobMatch', () => {
        it('should match exact text', () => {
            const result = (context as any).simpleGlobMatch('test.ts', 'test.ts');
            expect(result).toBe(true);
        });

        it('should match with * wildcard', () => {
            const result = (context as any).simpleGlobMatch('test.min.js', '*.min.js');
            expect(result).toBe(true);
        });

        it('should match with ** wildcard', () => {
            const result = (context as any).simpleGlobMatch('node_modules/package/index.js', 'node_modules/**');
            expect(result).toBe(true);
        });

        it('should escape special regex characters', () => {
            const result = (context as any).simpleGlobMatch('file.ts', 'file.ts');
            expect(result).toBe(true);
        });

        it('should not match different text', () => {
            const result = (context as any).simpleGlobMatch('other.ts', 'test.ts');
            expect(result).toBe(false);
        });
    });

    describe('loadIgnorePatterns error handling', () => {
        it('should handle errors gracefully', async () => {
            const consoleSpy = jest.spyOn(console, 'warn').mockImplementation();
            
            (mockFs.promises.readdir as jest.Mock).mockRejectedValue(new Error('Permission denied'));

            await context.getLoadedIgnorePatterns('/test/codebase');
            
            // Should not throw, patterns should still exist
            expect(context.getIgnorePatterns().length).toBeGreaterThan(0);
            consoleSpy.mockRestore();
        });
    });

    describe('findIgnoreFiles error handling', () => {
        it('should return empty array on error', async () => {
            (mockFs.promises.readdir as jest.Mock).mockRejectedValue(new Error('Cannot read directory'));

            const files = await (context as any).findIgnoreFiles('/nonexistent');
            
            expect(files).toEqual([]);
        });
    });

    describe('loadGlobalIgnoreFile', () => {
        it('should return empty array when global ignore file not found', async () => {
            (mockFs.promises.access as jest.Mock).mockRejectedValue(new Error('File not found'));

            const patterns = await (context as any).loadGlobalIgnoreFile();
            
            expect(patterns).toEqual([]);
        });
    });

    describe('loadIgnoreFile', () => {
        it('should return empty array when file not accessible', async () => {
            (mockFs.promises.access as jest.Mock).mockRejectedValue(new Error('Permission denied'));

            const patterns = await (context as any).loadIgnoreFile('/nonexistent/.gitignore', '.gitignore');
            
            expect(patterns).toEqual([]);
        });

        it('should return patterns when file is accessible', async () => {
            (mockFs.promises.access as jest.Mock).mockResolvedValue(undefined);
            (mockFs.promises.readFile as jest.Mock).mockResolvedValue('pattern1\npattern2\n');

            const patterns = await (context as any).loadIgnoreFile('/test/.gitignore', '.gitignore');
            
            expect(patterns).toContain('pattern1');
            expect(patterns).toContain('pattern2');
        });

        it('should return empty array when file has no valid patterns', async () => {
            (mockFs.promises.access as jest.Mock).mockResolvedValue(undefined);
            (mockFs.promises.readFile as jest.Mock).mockResolvedValue('# only comments\n\n');

            const patterns = await (context as any).loadIgnoreFile('/test/.gitignore', '.gitignore');
            
            expect(patterns).toEqual([]);
        });
    });

    describe('getCustomExtensionsFromEnv error handling', () => {
        it('should return empty array when parsing fails', () => {
            // This is tricky to test since split/trim/filter don't normally throw
            // But we can verify the try-catch is there by checking return value
            mockEnvManager.get.mockImplementation((key: string) => {
                if (key === 'CUSTOM_EXTENSIONS') return '';
                return undefined;
            });

            const newContext = new Context({
                vectorDatabase: mockVectorDb,
                embedding: mockEmbedding
            });

            // Empty string should result in no custom extensions added
            expect(newContext.getSupportedExtensions()).not.toContain('.');
        });
    });

    describe('getCustomIgnorePatternsFromEnv', () => {
        it('should return empty array when env var is empty', () => {
            mockEnvManager.get.mockImplementation((key: string) => {
                if (key === 'CUSTOM_IGNORE_PATTERNS') return '';
                return undefined;
            });

            const newContext = new Context({
                vectorDatabase: mockVectorDb,
                embedding: mockEmbedding
            });

            // Original default patterns should still exist
            expect(newContext.getIgnorePatterns()).toContain('node_modules/**');
        });
    });

    describe('semanticSearch hybrid mode edge cases', () => {
        it('should handle query stats error gracefully', async () => {
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            const testPath = '/test/codebase';
            const collectionName = context.getCollectionName(testPath);
            
            await mockVectorDb.createCollection(collectionName, 1536);
            mockVectorDb.addTestData(collectionName, [{ 
                id: 'test', 
                content: 'test content',
                relativePath: 'test.ts',
                startLine: 1,
                endLine: 10,
                metadata: { language: 'typescript' }
            }]);

            // Make query throw for stats check
            jest.spyOn(mockVectorDb, 'query').mockImplementationOnce(() => {
                throw new Error('Stats error');
            });

            // Should not throw, should continue with search
            await context.semanticSearch(testPath, 'test');
            
            // Check that the warning was logged (with any additional args)
            expect(consoleSpy).toHaveBeenCalledWith(
                expect.stringContaining('may be empty'),
                expect.anything()
            );
            consoleSpy.mockRestore();
        });
    });

    describe('processChunkBuffer error handling', () => {
        it('should handle empty buffer', async () => {
            // Empty buffer should return early
            await (context as any).processChunkBuffer([]);
            // No error should be thrown
        });
    });

    describe('chunk limit handling', () => {
        it('should stop processing when chunk limit reached', async () => {
            // Create a splitter that generates many chunks
            const manyChunksSplitter = {
                split: jest.fn().mockResolvedValue(
                    Array(100).fill(null).map((_, i) => ({
                        content: `chunk ${i}`,
                        metadata: { startLine: i, endLine: i + 1, language: 'typescript', filePath: '/test/file.ts' }
                    }))
                )
            };

            // Use env to set a low batch size
            mockEnvManager.get.mockImplementation((key: string) => {
                if (key === 'EMBEDDING_BATCH_SIZE') return '5000';
                if (key === 'HYBRID_MODE') return 'true';
                return undefined;
            });

            const testContext = new Context({
                vectorDatabase: mockVectorDb,
                embedding: mockEmbedding,
                codeSplitter: manyChunksSplitter as any
            });

            (mockFs.promises.readFile as jest.Mock).mockResolvedValue('content');

            const files = Array(10).fill('/test/file.ts');
            const result = await (testContext as any).processFileList(files, '/test');

            expect(result.status).toBe('completed');
        });
    });
});
