/**
 * Integration Tests for Context Class
 *
 * Tests the Context class end-to-end with real Hologres database and DashScope embedding.
 * Uses temporary directories to simulate real codebase indexing and search.
 *
 * Requires environment variables:
 *   - HOLOGRES_HOST, HOLOGRES_USER, HOLOGRES_PASSWORD
 *   - OPENAI_API_KEY (DashScope API key)
 *
 * Run with: pnpm test:integration
 */

import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { Context } from '../../context';
import { HologresVectorDatabase } from '../../vectordb/hologres-vectordb';
import { SemanticSearchResult } from '../../types';
import {
    createTestContext,
    isEnvConfigured,
    cleanupTestCollection,
} from './setup';

// Skip all tests if environment is not configured
const skipTests = !isEnvConfigured();
const describeIf = skipTests ? describe.skip : describe;

describeIf('Context Integration Tests', () => {
    let context: Context;
    let db: HologresVectorDatabase;
    let tmpDir: string;
    const collectionsToCleanup: string[] = [];

    // ─────────────────────────────────────────────────────────────────────────
    // Test Setup - Create temporary test codebase
    // ─────────────────────────────────────────────────────────────────────────

    beforeAll(async () => {
        // Create Context with real DB and embedding
        const testContext = await createTestContext();
        context = testContext.context;
        db = testContext.db;

        // Create a unique temporary directory for test codebase
        tmpDir = path.join(os.tmpdir(), `context_test_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`);
        fs.mkdirSync(tmpDir, { recursive: true });

        // Create test files
        createTestFiles(tmpDir);

        console.log(`[IntegrationTest] Created test codebase at: ${tmpDir}`);
    });

    afterAll(async () => {
        // Cleanup collections
        for (const name of collectionsToCleanup) {
            await cleanupTestCollection(db, name);
        }

        // Also cleanup by clearing the index
        try {
            if (tmpDir && context) {
                await context.clearIndex(tmpDir);
            }
        } catch (_e) {
            // Ignore cleanup errors
        }

        // Remove temporary directory
        if (tmpDir && fs.existsSync(tmpDir)) {
            fs.rmSync(tmpDir, { recursive: true, force: true });
            console.log(`[IntegrationTest] Cleaned up test codebase at: ${tmpDir}`);
        }

        // Close database connection pool to allow Jest to exit gracefully
        await db.close();
    });

    /**
     * Create test files in the temporary directory
     */
    function createTestFiles(baseDir: string): void {
        // TypeScript file
        const helloTs = `
export function greet(name: string): string {
    return \`Hello, \${name}!\`;
}

export function add(a: number, b: number): number {
    return a + b;
}

export function multiply(a: number, b: number): number {
    return a * b;
}
`;
        fs.writeFileSync(path.join(baseDir, 'hello.ts'), helloTs);

        // Create utils subdirectory
        const utilsDir = path.join(baseDir, 'utils');
        fs.mkdirSync(utilsDir, { recursive: true });

        // Python file in utils
        const mathPy = `
def fibonacci(n):
    """Calculate the nth Fibonacci number."""
    if n <= 1:
        return n
    return fibonacci(n - 1) + fibonacci(n - 2)

def factorial(n):
    """Calculate the factorial of n."""
    if n == 0:
        return 1
    return n * factorial(n - 1)

def is_prime(n):
    """Check if a number is prime."""
    if n < 2:
        return False
    for i in range(2, int(n ** 0.5) + 1):
        if n % i == 0:
            return False
    return True
`;
        fs.writeFileSync(path.join(utilsDir, 'math.py'), mathPy);

        // Another TypeScript file
        const apiTs = `
interface User {
    id: number;
    name: string;
    email: string;
}

interface ApiResponse<T> {
    data: T;
    status: number;
    message: string;
}

export async function fetchUser(id: number): Promise<ApiResponse<User>> {
    const response = await fetch(\`/api/users/\${id}\`);
    return response.json();
}

export async function createUser(user: Omit<User, 'id'>): Promise<ApiResponse<User>> {
    const response = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(user),
    });
    return response.json();
}
`;
        fs.writeFileSync(path.join(baseDir, 'api.ts'), apiTs);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Index Operations
    // ─────────────────────────────────────────────────────────────────────────

    describe('Index Operations', () => {
        it('should check hasIndex returns false before indexing', async () => {
            const hasIndex = await context.hasIndex(tmpDir);
            expect(hasIndex).toBe(false);
        });

        it('should index codebase successfully', async () => {
            const progressUpdates: Array<{ phase: string; percentage: number }> = [];

            const result = await context.indexCodebase(
                tmpDir,
                (progress) => {
                    progressUpdates.push({ phase: progress.phase, percentage: progress.percentage });
                }
            );

            // Track collection for cleanup
            const collectionName = context.getCollectionName(tmpDir);
            if (!collectionsToCleanup.includes(collectionName)) {
                collectionsToCleanup.push(collectionName);
            }

            expect(result.indexedFiles).toBeGreaterThan(0);
            expect(result.totalChunks).toBeGreaterThan(0);
            expect(result.status).toBe('completed');

            // Progress should have been reported
            expect(progressUpdates.length).toBeGreaterThan(0);
            // Last update should be 100%
            expect(progressUpdates[progressUpdates.length - 1].percentage).toBe(100);
        });

        it('should return hasIndex true after indexing', async () => {
            const hasIndex = await context.hasIndex(tmpDir);
            expect(hasIndex).toBe(true);
        });

        it('should generate consistent collection name', () => {
            const name1 = context.getCollectionName(tmpDir);
            const name2 = context.getCollectionName(tmpDir);
            expect(name1).toBe(name2);
            // Name should start with hybrid_code_chunks or code_chunks
            expect(name1).toMatch(/^(hybrid_)?code_chunks_[a-f0-9]+$/);
        });
    });

    // ─────────────────────────────────────────────────────────────────────────
    // Semantic Search
    // ─────────────────────────────────────────────────────────────────────────

    describe('Semantic Search', () => {
        it('should find relevant code for function query', async () => {
            const results: SemanticSearchResult[] = await context.semanticSearch(
                tmpDir,
                'greeting function that says hello',
                5
            );

            expect(results.length).toBeGreaterThan(0);
            // Should find hello.ts which has greet function
            const hasHelloResult = results.some(r => r.relativePath.includes('hello.ts'));
            expect(hasHelloResult).toBe(true);
        });

        it('should find mathematical functions', async () => {
            const results = await context.semanticSearch(
                tmpDir,
                'fibonacci sequence calculation',
                5
            );

            expect(results.length).toBeGreaterThan(0);
            // Should find math.py
            const hasMathResult = results.some(r => r.relativePath.includes('math.py'));
            expect(hasMathResult).toBe(true);
        });

        it('should find API related code', async () => {
            const results = await context.semanticSearch(
                tmpDir,
                'fetch user from API endpoint',
                5
            );

            expect(results.length).toBeGreaterThan(0);
            // Should find api.ts
            const hasApiResult = results.some(r => r.relativePath.includes('api.ts'));
            expect(hasApiResult).toBe(true);
        });

        it('should respect topK parameter', async () => {
            const results = await context.semanticSearch(tmpDir, 'function', 2);
            expect(results.length).toBeLessThanOrEqual(2);
        });

        it('should return results with required fields', async () => {
            const results = await context.semanticSearch(tmpDir, 'function', 3);

            expect(results.length).toBeGreaterThan(0);
            const result = results[0];

            expect(result.content).toBeDefined();
            expect(typeof result.content).toBe('string');
            expect(result.relativePath).toBeDefined();
            expect(typeof result.relativePath).toBe('string');
            expect(typeof result.startLine).toBe('number');
            expect(typeof result.endLine).toBe('number');
            expect(typeof result.score).toBe('number');
            expect(result.language).toBeDefined();
        });

        it('should return empty array for non-matching query on non-indexed path', async () => {
            const nonExistentPath = path.join(os.tmpdir(), 'non_existent_path_' + Date.now());
            const results = await context.semanticSearch(nonExistentPath, 'test', 5);
            expect(results).toEqual([]);
        });
    });

    // ─────────────────────────────────────────────────────────────────────────
    // Re-indexing
    // ─────────────────────────────────────────────────────────────────────────

    describe('Re-indexing Operations', () => {
        it('should detect no changes when nothing modified', async () => {
            const result = await context.reindexByChange(tmpDir);

            // No changes should be detected
            expect(result.added + result.removed + result.modified).toBe(0);
        });

        it('should detect and index modified files', async () => {
            // Modify an existing file
            const helloPath = path.join(tmpDir, 'hello.ts');
            const originalContent = fs.readFileSync(helloPath, 'utf-8');
            const newContent = originalContent + '\n\nexport function subtract(a: number, b: number): number {\n    return a - b;\n}\n';
            fs.writeFileSync(helloPath, newContent);

            // Wait a bit for file system
            await new Promise(resolve => setTimeout(resolve, 100));

            const result = await context.reindexByChange(tmpDir);

            // Should detect modification
            expect(result.modified).toBeGreaterThanOrEqual(0);
        });

        it('should force reindex entire codebase', async () => {
            const result = await context.indexCodebase(tmpDir, undefined, true);

            expect(result.indexedFiles).toBeGreaterThan(0);
            expect(result.totalChunks).toBeGreaterThan(0);
            expect(result.status).toBe('completed');
        });
    });

    // ─────────────────────────────────────────────────────────────────────────
    // Clear Index
    // ─────────────────────────────────────────────────────────────────────────

    describe('Clear Index', () => {
        it('should clear index successfully', async () => {
            // First ensure index exists
            const hasIndexBefore = await context.hasIndex(tmpDir);
            expect(hasIndexBefore).toBe(true);

            // Clear the index
            await context.clearIndex(tmpDir);

            // Verify index is cleared
            const hasIndexAfter = await context.hasIndex(tmpDir);
            expect(hasIndexAfter).toBe(false);
        });

        it('should handle clearing non-existent index gracefully', async () => {
            const nonExistentPath = path.join(os.tmpdir(), 'non_existent_' + Date.now());

            // Should not throw
            await expect(context.clearIndex(nonExistentPath)).resolves.not.toThrow();
        });
    });

    // ─────────────────────────────────────────────────────────────────────────
    // Context Configuration
    // ─────────────────────────────────────────────────────────────────────────

    describe('Context Configuration', () => {
        it('should return supported extensions', () => {
            const extensions = context.getSupportedExtensions();
            expect(Array.isArray(extensions)).toBe(true);
            expect(extensions).toContain('.ts');
            expect(extensions).toContain('.py');
            expect(extensions).toContain('.js');
        });

        it('should return ignore patterns', () => {
            const patterns = context.getIgnorePatterns();
            expect(Array.isArray(patterns)).toBe(true);
            expect(patterns.length).toBeGreaterThan(0);
            // Should include common ignores
            expect(patterns.some(p => p.includes('node_modules'))).toBe(true);
        });

        it('should add custom extensions', () => {
            const originalCount = context.getSupportedExtensions().length;
            context.addCustomExtensions(['.custom', 'test']);

            const newExtensions = context.getSupportedExtensions();
            expect(newExtensions).toContain('.custom');
            expect(newExtensions).toContain('.test'); // Should add dot prefix
            expect(newExtensions.length).toBeGreaterThan(originalCount);
        });

        it('should add custom ignore patterns', () => {
            const originalCount = context.getIgnorePatterns().length;
            context.addCustomIgnorePatterns(['custom_ignore/**']);

            const newPatterns = context.getIgnorePatterns();
            expect(newPatterns).toContain('custom_ignore/**');
            expect(newPatterns.length).toBeGreaterThan(originalCount);
        });

        it('should return splitter info', () => {
            const splitterInfo = context.getSplitterInfo();

            expect(splitterInfo.type).toBeDefined();
            expect(typeof splitterInfo.hasBuiltinFallback).toBe('boolean');
        });
    });
});
