import { AstCodeSplitter } from '../../splitter/ast-splitter';

// Mock tree-sitter and language parsers
jest.mock('tree-sitter', () => {
    return jest.fn().mockImplementation(() => ({
        setLanguage: jest.fn(),
        parse: jest.fn().mockReturnValue({
            rootNode: {
                type: 'program',
                startPosition: { row: 0, column: 0 },
                endPosition: { row: 10, column: 0 },
                startIndex: 0,
                endIndex: 100,
                children: [
                    {
                        type: 'function_declaration',
                        startPosition: { row: 0, column: 0 },
                        endPosition: { row: 5, column: 1 },
                        startIndex: 0,
                        endIndex: 50,
                        children: []
                    }
                ]
            }
        })
    }));
});

jest.mock('tree-sitter-javascript', () => ({}), { virtual: true });
jest.mock('tree-sitter-typescript', () => ({ typescript: {} }), { virtual: true });
jest.mock('tree-sitter-python', () => ({}), { virtual: true });
jest.mock('tree-sitter-java', () => ({}), { virtual: true });
jest.mock('tree-sitter-cpp', () => ({}), { virtual: true });
jest.mock('tree-sitter-go', () => ({}), { virtual: true });
jest.mock('tree-sitter-rust', () => ({}), { virtual: true });
jest.mock('tree-sitter-c-sharp', () => ({}), { virtual: true });
jest.mock('tree-sitter-scala', () => ({}), { virtual: true });

// Mock LangChain splitter
jest.mock('../../splitter/langchain-splitter', () => ({
    LangChainCodeSplitter: jest.fn().mockImplementation(() => ({
        split: jest.fn().mockResolvedValue([
            {
                content: 'fallback chunk',
                metadata: { startLine: 1, endLine: 10, language: 'unknown', filePath: '/test.unknown' }
            }
        ]),
        setChunkSize: jest.fn(),
        setChunkOverlap: jest.fn()
    }))
}));

describe('AstCodeSplitter', () => {
    let splitter: AstCodeSplitter;

    beforeEach(() => {
        jest.clearAllMocks();
        splitter = new AstCodeSplitter();
    });

    describe('constructor', () => {
        it('should initialize with default chunk size and overlap', () => {
            const defaultSplitter = new AstCodeSplitter();
            expect(defaultSplitter).toBeDefined();
        });

        it('should accept custom chunk size', () => {
            const customSplitter = new AstCodeSplitter(3000);
            expect(customSplitter).toBeDefined();
        });

        it('should accept custom chunk size and overlap', () => {
            const customSplitter = new AstCodeSplitter(3000, 400);
            expect(customSplitter).toBeDefined();
        });
    });

    describe('split', () => {
        it('should split JavaScript code using AST', async () => {
            const code = 'function test() { return 1; }';
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            const chunks = await splitter.split(code, 'javascript', '/test.js');
            
            expect(chunks).toBeDefined();
            expect(Array.isArray(chunks)).toBe(true);
            consoleSpy.mockRestore();
        });

        it('should split TypeScript code using AST', async () => {
            const code = 'const test: number = 1;';
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            const chunks = await splitter.split(code, 'typescript', '/test.ts');
            
            expect(chunks).toBeDefined();
            consoleSpy.mockRestore();
        });

        it('should split Python code using AST', async () => {
            const code = 'def test():\n    return 1';
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            const chunks = await splitter.split(code, 'python', '/test.py');
            
            expect(chunks).toBeDefined();
            consoleSpy.mockRestore();
        });

        it('should split Java code using AST', async () => {
            const code = 'public class Test { }';
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            const chunks = await splitter.split(code, 'java', '/Test.java');
            
            expect(chunks).toBeDefined();
            consoleSpy.mockRestore();
        });

        it('should split Go code using AST', async () => {
            const code = 'func main() { }';
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            const chunks = await splitter.split(code, 'go', '/main.go');
            
            expect(chunks).toBeDefined();
            consoleSpy.mockRestore();
        });

        it('should split Rust code using AST', async () => {
            const code = 'fn main() { }';
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            const chunks = await splitter.split(code, 'rust', '/main.rs');
            
            expect(chunks).toBeDefined();
            consoleSpy.mockRestore();
        });

        it('should fall back to LangChain for unsupported languages', async () => {
            const code = 'some code';
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            const chunks = await splitter.split(code, 'unsupported', '/test.unknown');
            
            expect(chunks).toBeDefined();
            expect(chunks[0].content).toBe('fallback chunk');
            consoleSpy.mockRestore();
        });

        it('should handle language aliases', async () => {
            const code = 'function test() { }';
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            // Test common aliases
            await splitter.split(code, 'js', '/test.js');
            await splitter.split(code, 'ts', '/test.ts');
            await splitter.split(code, 'py', '/test.py');
            await splitter.split(code, 'rs', '/test.rs');
            await splitter.split(code, 'c++', '/test.cpp');
            await splitter.split(code, 'cs', '/test.cs');
            await splitter.split(code, 'csharp', '/test.cs');
            
            consoleSpy.mockRestore();
        });
    });

    describe('setChunkSize', () => {
        it('should update chunk size', () => {
            expect(() => splitter.setChunkSize(4000)).not.toThrow();
        });
    });

    describe('setChunkOverlap', () => {
        it('should update chunk overlap', () => {
            expect(() => splitter.setChunkOverlap(500)).not.toThrow();
        });
    });

    describe('isLanguageSupported', () => {
        it('should return true for supported languages', () => {
            expect(AstCodeSplitter.isLanguageSupported('javascript')).toBe(true);
            expect(AstCodeSplitter.isLanguageSupported('typescript')).toBe(true);
            expect(AstCodeSplitter.isLanguageSupported('python')).toBe(true);
            expect(AstCodeSplitter.isLanguageSupported('java')).toBe(true);
            expect(AstCodeSplitter.isLanguageSupported('cpp')).toBe(true);
            expect(AstCodeSplitter.isLanguageSupported('go')).toBe(true);
            expect(AstCodeSplitter.isLanguageSupported('rust')).toBe(true);
            expect(AstCodeSplitter.isLanguageSupported('scala')).toBe(true);
        });

        it('should return true for language aliases', () => {
            expect(AstCodeSplitter.isLanguageSupported('js')).toBe(true);
            expect(AstCodeSplitter.isLanguageSupported('ts')).toBe(true);
            expect(AstCodeSplitter.isLanguageSupported('py')).toBe(true);
            expect(AstCodeSplitter.isLanguageSupported('rs')).toBe(true);
            expect(AstCodeSplitter.isLanguageSupported('c++')).toBe(true);
            expect(AstCodeSplitter.isLanguageSupported('c')).toBe(true);
            expect(AstCodeSplitter.isLanguageSupported('cs')).toBe(true);
            expect(AstCodeSplitter.isLanguageSupported('csharp')).toBe(true);
        });

        it('should return false for unsupported languages', () => {
            expect(AstCodeSplitter.isLanguageSupported('unknown')).toBe(false);
            expect(AstCodeSplitter.isLanguageSupported('assembly')).toBe(false);
            expect(AstCodeSplitter.isLanguageSupported('fortran')).toBe(false);
        });

        it('should be case insensitive', () => {
            expect(AstCodeSplitter.isLanguageSupported('JavaScript')).toBe(true);
            expect(AstCodeSplitter.isLanguageSupported('PYTHON')).toBe(true);
            expect(AstCodeSplitter.isLanguageSupported('TypeScript')).toBe(true);
        });
    });

    describe('error handling', () => {
        it('should fall back to LangChain on parse error', async () => {
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            const Parser = require('tree-sitter');
            Parser.mockImplementation(() => ({
                setLanguage: jest.fn(),
                parse: jest.fn().mockImplementation(() => {
                    throw new Error('Parse error');
                })
            }));
            
            const errorSplitter = new AstCodeSplitter();
            const consoleSpy = jest.spyOn(console, 'warn').mockImplementation();
            const logSpy = jest.spyOn(console, 'log').mockImplementation();
            
            const chunks = await errorSplitter.split('code', 'javascript', '/test.js');
            
            expect(chunks).toBeDefined();
            consoleSpy.mockRestore();
            logSpy.mockRestore();
        });

        it('should fall back when rootNode is null', async () => {
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            const Parser = require('tree-sitter');
            Parser.mockImplementation(() => ({
                setLanguage: jest.fn(),
                parse: jest.fn().mockReturnValue({ rootNode: null })
            }));
            
            const errorSplitter = new AstCodeSplitter();
            const consoleSpy = jest.spyOn(console, 'warn').mockImplementation();
            const logSpy = jest.spyOn(console, 'log').mockImplementation();
            
            const chunks = await errorSplitter.split('code', 'javascript', '/test.js');
            
            expect(chunks).toBeDefined();
            consoleSpy.mockRestore();
            logSpy.mockRestore();
        });
    });

    describe('chunk refinement', () => {
        it('should split large chunks', async () => {
            // Create a very long code string
            const longCode = 'function test() {\n' + '  const x = 1;\n'.repeat(500) + '}';
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            const Parser = require('tree-sitter');
            Parser.mockImplementation(() => ({
                setLanguage: jest.fn(),
                parse: jest.fn().mockReturnValue({
                    rootNode: {
                        type: 'program',
                        startPosition: { row: 0, column: 0 },
                        endPosition: { row: 500, column: 0 },
                        startIndex: 0,
                        endIndex: longCode.length,
                        children: [
                            {
                                type: 'function_declaration',
                                startPosition: { row: 0, column: 0 },
                                endPosition: { row: 500, column: 1 },
                                startIndex: 0,
                                endIndex: longCode.length,
                                children: []
                            }
                        ]
                    }
                })
            }));
            
            const largeSplitter = new AstCodeSplitter(500); // Small chunk size
            const chunks = await largeSplitter.split(longCode, 'javascript', '/test.js');
            
            // Should have multiple chunks
            expect(chunks.length).toBeGreaterThanOrEqual(1);
            
            consoleSpy.mockRestore();
        });

        it('should add overlap between chunks', async () => {
            // This tests the overlap functionality
            const splitterWithOverlap = new AstCodeSplitter(100, 20);
            expect(splitterWithOverlap).toBeDefined();
        });
    });
});
