import { LangChainCodeSplitter } from '../../splitter/langchain-splitter';

// Mock langchain/text_splitter with factory function
jest.mock('langchain/text_splitter', () => {
    const MockRecursiveCharacterTextSplitter = Object.assign(
        jest.fn().mockImplementation(() => ({
            createDocuments: jest.fn().mockResolvedValue([
                {
                    pageContent: 'fallback chunk',
                    metadata: {}
                }
            ])
        })),
        {
            fromLanguage: jest.fn().mockReturnValue({
                createDocuments: jest.fn().mockResolvedValue([
                    {
                        pageContent: 'chunk 1',
                        metadata: { loc: { lines: { from: 1, to: 5 } } }
                    },
                    {
                        pageContent: 'chunk 2',
                        metadata: { loc: { lines: { from: 6, to: 10 } } }
                    }
                ])
            })
        }
    );
    return { RecursiveCharacterTextSplitter: MockRecursiveCharacterTextSplitter };
});

describe('LangChainCodeSplitter', () => {
    let splitter: LangChainCodeSplitter;

    beforeEach(() => {
        jest.clearAllMocks();
        splitter = new LangChainCodeSplitter();
    });

    describe('constructor', () => {
        it('should initialize with default chunk size and overlap', () => {
            const defaultSplitter = new LangChainCodeSplitter();
            // Test by trying to split - the internal values are private
            expect(defaultSplitter).toBeDefined();
        });

        it('should accept custom chunk size', () => {
            const customSplitter = new LangChainCodeSplitter(2000);
            expect(customSplitter).toBeDefined();
        });

        it('should accept custom chunk size and overlap', () => {
            const customSplitter = new LangChainCodeSplitter(2000, 300);
            expect(customSplitter).toBeDefined();
        });
    });

    describe('split', () => {
        it('should split JavaScript code', async () => {
            const code = 'function test() { return 1; }';
            const chunks = await splitter.split(code, 'javascript', '/test.js');

            expect(chunks).toBeDefined();
            expect(Array.isArray(chunks)).toBe(true);
        });

        it('should split TypeScript code', async () => {
            const code = 'const test: number = 1;';
            const chunks = await splitter.split(code, 'typescript', '/test.ts');

            expect(chunks).toBeDefined();
        });

        it('should split Python code', async () => {
            const code = 'def test():\n    return 1';
            const chunks = await splitter.split(code, 'python', '/test.py');

            expect(chunks).toBeDefined();
        });

        it('should include correct metadata in chunks', async () => {
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            const { RecursiveCharacterTextSplitter } = require('langchain/text_splitter');
            RecursiveCharacterTextSplitter.fromLanguage.mockReturnValue({
                createDocuments: jest.fn().mockResolvedValue([
                    {
                        pageContent: 'test content',
                        metadata: { loc: { lines: { from: 5, to: 10 } } }
                    }
                ])
            });

            const chunks = await splitter.split('code', 'javascript', '/test.js');

            expect(chunks[0].metadata.startLine).toBe(5);
            expect(chunks[0].metadata.endLine).toBe(10);
            expect(chunks[0].metadata.language).toBe('javascript');
            expect(chunks[0].metadata.filePath).toBe('/test.js');
        });

        it('should handle missing line info in metadata', async () => {
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            const { RecursiveCharacterTextSplitter } = require('langchain/text_splitter');
            RecursiveCharacterTextSplitter.fromLanguage.mockReturnValue({
                createDocuments: jest.fn().mockResolvedValue([
                    {
                        pageContent: 'test content',
                        metadata: {} // No loc info
                    }
                ])
            });

            const chunks = await splitter.split('code', 'javascript', '/test.js');

            expect(chunks[0].metadata.startLine).toBe(1);
            expect(chunks[0].metadata.endLine).toBe(1);
        });
    });

    describe('language mapping', () => {
        it('should map common language aliases', async () => {
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            const { RecursiveCharacterTextSplitter } = require('langchain/text_splitter');
            
            // Test various language mappings
            await splitter.split('code', 'javascript', '/test.js');
            expect(RecursiveCharacterTextSplitter.fromLanguage).toHaveBeenCalledWith('js', expect.any(Object));

            jest.clearAllMocks();
            await splitter.split('code', 'python', '/test.py');
            expect(RecursiveCharacterTextSplitter.fromLanguage).toHaveBeenCalledWith('python', expect.any(Object));

            jest.clearAllMocks();
            await splitter.split('code', 'java', '/test.java');
            expect(RecursiveCharacterTextSplitter.fromLanguage).toHaveBeenCalledWith('java', expect.any(Object));
        });

        it('should use fallback for unsupported languages', async () => {
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            const { RecursiveCharacterTextSplitter } = require('langchain/text_splitter');
            
            // Mock to throw for unsupported language
            RecursiveCharacterTextSplitter.fromLanguage.mockImplementation(() => {
                throw new Error('Unsupported language');
            });

            // The fallback creates a new splitter, so we need to test indirectly
            const chunks = await splitter.split('code', 'unsupported', '/test.unknown');

            // Should still return chunks even with fallback
            expect(chunks).toBeDefined();
            expect(Array.isArray(chunks)).toBe(true);
        });
    });

    describe('setChunkSize', () => {
        it('should update chunk size', () => {
            splitter.setChunkSize(3000);
            // No direct way to test, but method should not throw
            expect(() => splitter.setChunkSize(3000)).not.toThrow();
        });
    });

    describe('setChunkOverlap', () => {
        it('should update chunk overlap', () => {
            splitter.setChunkOverlap(500);
            // No direct way to test, but method should not throw
            expect(() => splitter.setChunkOverlap(500)).not.toThrow();
        });
    });

    describe('error handling', () => {
        it('should fallback on splitter error', async () => {
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            const { RecursiveCharacterTextSplitter } = require('langchain/text_splitter');
            
            RecursiveCharacterTextSplitter.fromLanguage.mockReturnValue({
                createDocuments: jest.fn().mockRejectedValue(new Error('Split error'))
            });

            // Should not throw, should fallback
            const consoleSpy = jest.spyOn(console, 'error').mockImplementation();
            
            const chunks = await splitter.split('code', 'javascript', '/test.js');
            
            // Should have fallen back to generic splitter
            expect(chunks).toBeDefined();
            consoleSpy.mockRestore();
        });
    });
});
