/**
 * Integration Tests for MCP Tools Equivalent Functionality
 *
 * Tests the core functionality that MCP tools rely on through the Context API.
 * This tests the same operations that the MCP server's 4 tools provide:
 *   - index: context.indexCodebase()
 *   - search: context.semanticSearch()
 *   - status: context.hasIndex()
 *   - clear: context.clearIndex()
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
import {
    createTestContext,
    isEnvConfigured,
    cleanupTestCollection,
} from './setup';

// Skip all tests if environment is not configured
const skipTests = !isEnvConfigured();
const describeIf = skipTests ? describe.skip : describe;

describeIf('MCP Tools Integration Tests', () => {
    let context: Context;
    let db: HologresVectorDatabase;
    let tmpDir: string;
    const collectionsToCleanup: string[] = [];

    // ─────────────────────────────────────────────────────────────────────────
    // Test Setup
    // ─────────────────────────────────────────────────────────────────────────

    beforeAll(async () => {
        const testContext = await createTestContext();
        context = testContext.context;
        db = testContext.db;

        // Create unique temporary directory
        tmpDir = path.join(os.tmpdir(), `mcp_test_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`);
        fs.mkdirSync(tmpDir, { recursive: true });

        // Create test files for MCP tool testing
        createMcpTestFiles(tmpDir);

        console.log(`[MCPTest] Created test codebase at: ${tmpDir}`);
    });

    afterAll(async () => {
        // Cleanup collections
        for (const name of collectionsToCleanup) {
            await cleanupTestCollection(db, name);
        }

        // Clear index
        try {
            if (tmpDir && context) {
                await context.clearIndex(tmpDir);
            }
        } catch (_e) {
            // Ignore
        }

        // Remove temporary directory
        if (tmpDir && fs.existsSync(tmpDir)) {
            fs.rmSync(tmpDir, { recursive: true, force: true });
        }

        // Close database connection pool to allow Jest to exit gracefully
        await db.close();
    });

    function createMcpTestFiles(baseDir: string): void {
        // auth.ts - Authentication module
        const authTs = `
import { hash, compare } from 'bcrypt';
import { sign, verify } from 'jsonwebtoken';

interface User {
    id: string;
    email: string;
    passwordHash: string;
}

interface AuthToken {
    userId: string;
    exp: number;
}

const JWT_SECRET = process.env.JWT_SECRET || 'secret';

export async function hashPassword(password: string): Promise<string> {
    return hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
    return compare(password, hash);
}

export function generateToken(userId: string): string {
    return sign({ userId }, JWT_SECRET, { expiresIn: '24h' });
}

export function validateToken(token: string): AuthToken | null {
    try {
        return verify(token, JWT_SECRET) as AuthToken;
    } catch {
        return null;
    }
}
`;
        fs.writeFileSync(path.join(baseDir, 'auth.ts'), authTs);

        // database.ts - Database operations
        const databaseTs = `
import { Pool, PoolClient } from 'pg';

interface DatabaseConfig {
    host: string;
    port: number;
    database: string;
    user: string;
    password: string;
}

let pool: Pool | null = null;

export async function initializeDatabase(config: DatabaseConfig): Promise<void> {
    pool = new Pool({
        host: config.host,
        port: config.port,
        database: config.database,
        user: config.user,
        password: config.password,
    });
    
    await pool.query('SELECT 1');
    console.log('Database connection established');
}

export async function executeQuery<T>(sql: string, params?: any[]): Promise<T[]> {
    if (!pool) throw new Error('Database not initialized');
    const result = await pool.query(sql, params);
    return result.rows;
}

export async function withTransaction<T>(
    callback: (client: PoolClient) => Promise<T>
): Promise<T> {
    if (!pool) throw new Error('Database not initialized');
    
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const result = await callback(client);
        await client.query('COMMIT');
        return result;
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
}
`;
        fs.writeFileSync(path.join(baseDir, 'database.ts'), databaseTs);

        // api/users.ts - User API endpoints
        const apiDir = path.join(baseDir, 'api');
        fs.mkdirSync(apiDir, { recursive: true });

        const usersTs = `
import { Request, Response, Router } from 'express';
import { hashPassword, generateToken, verifyPassword } from '../auth';
import { executeQuery, withTransaction } from '../database';

interface CreateUserRequest {
    email: string;
    password: string;
    name: string;
}

interface LoginRequest {
    email: string;
    password: string;
}

const router = Router();

router.post('/users', async (req: Request, res: Response) => {
    const { email, password, name }: CreateUserRequest = req.body;
    
    const passwordHash = await hashPassword(password);
    
    const [user] = await executeQuery(
        'INSERT INTO users (email, password_hash, name) VALUES ($1, $2, $3) RETURNING id, email, name',
        [email, passwordHash, name]
    );
    
    const token = generateToken(user.id);
    
    res.status(201).json({ user, token });
});

router.post('/login', async (req: Request, res: Response) => {
    const { email, password }: LoginRequest = req.body;
    
    const [user] = await executeQuery(
        'SELECT id, email, password_hash FROM users WHERE email = $1',
        [email]
    );
    
    if (!user || !(await verifyPassword(password, user.password_hash))) {
        return res.status(401).json({ error: 'Invalid credentials' });
    }
    
    const token = generateToken(user.id);
    res.json({ token });
});

router.get('/users/:id', async (req: Request, res: Response) => {
    const [user] = await executeQuery(
        'SELECT id, email, name, created_at FROM users WHERE id = $1',
        [req.params.id]
    );
    
    if (!user) {
        return res.status(404).json({ error: 'User not found' });
    }
    
    res.json(user);
});

export default router;
`;
        fs.writeFileSync(path.join(apiDir, 'users.ts'), usersTs);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // MCP Tool: status (hasIndex)
    // ─────────────────────────────────────────────────────────────────────────

    describe('MCP status tool equivalent (hasIndex)', () => {
        it('should return false for unindexed codebase', async () => {
            const status = await context.hasIndex(tmpDir);
            expect(status).toBe(false);
        });
    });

    // ─────────────────────────────────────────────────────────────────────────
    // MCP Tool: index (indexCodebase)
    // ─────────────────────────────────────────────────────────────────────────

    describe('MCP index tool equivalent (indexCodebase)', () => {
        it('should index codebase successfully', async () => {
            const result = await context.indexCodebase(tmpDir);

            // Track for cleanup
            const collectionName = context.getCollectionName(tmpDir);
            if (!collectionsToCleanup.includes(collectionName)) {
                collectionsToCleanup.push(collectionName);
            }

            expect(result.indexedFiles).toBe(3); // auth.ts, database.ts, api/users.ts
            expect(result.totalChunks).toBeGreaterThan(0);
            expect(result.status).toBe('completed');
        }, 120000);

        it('should report status as indexed after indexing', async () => {
            const status = await context.hasIndex(tmpDir);
            expect(status).toBe(true);
        });

        it('should force reindex when requested', async () => {
            const result = await context.indexCodebase(tmpDir, undefined, true);

            expect(result.indexedFiles).toBe(3);
            expect(result.totalChunks).toBeGreaterThan(0);
            expect(result.status).toBe('completed');
        }, 120000);

        it('should track progress during indexing', async () => {
            const progressUpdates: number[] = [];

            await context.indexCodebase(tmpDir, (progress) => {
                progressUpdates.push(progress.percentage);
            }, true);

            // Should have multiple progress updates
            expect(progressUpdates.length).toBeGreaterThan(0);
            // Should end at 100%
            expect(progressUpdates[progressUpdates.length - 1]).toBe(100);
            // Progress should be monotonically increasing
            for (let i = 1; i < progressUpdates.length; i++) {
                expect(progressUpdates[i]).toBeGreaterThanOrEqual(progressUpdates[i - 1]);
            }
        }, 120000);
    });

    // ─────────────────────────────────────────────────────────────────────────
    // MCP Tool: search (semanticSearch)
    // ─────────────────────────────────────────────────────────────────────────

    describe('MCP search tool equivalent (semanticSearch)', () => {
        it('should find authentication related code', async () => {
            const results = await context.semanticSearch(
                tmpDir,
                'password hashing and JWT token generation',
                5
            );

            expect(results.length).toBeGreaterThan(0);
            // Should find auth.ts
            const hasAuthResult = results.some(r =>
                r.relativePath.includes('auth.ts') ||
                r.content.includes('hashPassword') ||
                r.content.includes('generateToken')
            );
            expect(hasAuthResult).toBe(true);
        });

        it('should find database transaction code', async () => {
            const results = await context.semanticSearch(
                tmpDir,
                'database transaction with rollback',
                5
            );

            expect(results.length).toBeGreaterThan(0);
            // Should find database-related code (either by path or content)
            const hasDbResult = results.some(r =>
                r.relativePath.includes('database') ||
                r.content.toLowerCase().includes('transaction') ||
                r.content.toLowerCase().includes('database') ||
                r.content.toLowerCase().includes('pool') ||
                r.content.toLowerCase().includes('query')
            );
            expect(hasDbResult).toBe(true);
        });

        it('should find user API endpoints', async () => {
            const results = await context.semanticSearch(
                tmpDir,
                'create user API endpoint with email and password',
                5
            );

            expect(results.length).toBeGreaterThan(0);
            // Should find api/users.ts
            const hasUserApiResult = results.some(r =>
                r.relativePath.includes('users.ts') ||
                r.content.includes('router.post') ||
                r.content.includes('CreateUserRequest')
            );
            expect(hasUserApiResult).toBe(true);
        });

        it('should return results with all required fields', async () => {
            const results = await context.semanticSearch(tmpDir, 'function', 1);

            expect(results.length).toBeGreaterThan(0);

            const result = results[0];
            expect(typeof result.content).toBe('string');
            expect(typeof result.relativePath).toBe('string');
            expect(typeof result.startLine).toBe('number');
            expect(typeof result.endLine).toBe('number');
            expect(typeof result.score).toBe('number');
            expect(typeof result.language).toBe('string');
        });

        it('should respect topK parameter', async () => {
            const results = await context.semanticSearch(tmpDir, 'function', 2);
            expect(results.length).toBeLessThanOrEqual(2);
        });

        it('should rank results by relevance', async () => {
            const results = await context.semanticSearch(
                tmpDir,
                'JWT authentication token validation',
                3
            );

            expect(results.length).toBeGreaterThan(0);

            // Scores should be in descending order
            for (let i = 1; i < results.length; i++) {
                expect(results[i].score).toBeLessThanOrEqual(results[i - 1].score);
            }
        });

        it('should return empty array for non-existent index', async () => {
            const fakePath = path.join(os.tmpdir(), 'fake_path_' + Date.now());
            const results = await context.semanticSearch(fakePath, 'test', 5);
            expect(results).toEqual([]);
        });
    });

    // ─────────────────────────────────────────────────────────────────────────
    // MCP Tool: clear (clearIndex)
    // ─────────────────────────────────────────────────────────────────────────

    describe('MCP clear tool equivalent (clearIndex)', () => {
        it('should clear index and report progress', async () => {
            // First verify index exists
            expect(await context.hasIndex(tmpDir)).toBe(true);

            const progressUpdates: string[] = [];

            await context.clearIndex(tmpDir, (progress) => {
                progressUpdates.push(progress.phase);
            });

            // Should have progress updates
            expect(progressUpdates.length).toBeGreaterThan(0);
        });

        it('should report status as not indexed after clearing', async () => {
            const status = await context.hasIndex(tmpDir);
            expect(status).toBe(false);
        });

        it('should return empty search results after clearing', async () => {
            const results = await context.semanticSearch(tmpDir, 'function', 5);
            expect(results).toEqual([]);
        });

        it('should handle clearing already cleared index gracefully', async () => {
            // Should not throw when clearing non-existent index
            await expect(context.clearIndex(tmpDir)).resolves.not.toThrow();
        });
    });

    // ─────────────────────────────────────────────────────────────────────────
    // End-to-End Workflow
    // ─────────────────────────────────────────────────────────────────────────

    describe('End-to-End MCP Workflow', () => {
        it('should complete full index -> search -> clear workflow', async () => {
            // Step 1: Verify clean state
            expect(await context.hasIndex(tmpDir)).toBe(false);

            // Step 2: Index the codebase
            const indexResult = await context.indexCodebase(tmpDir);
            expect(indexResult.status).toBe('completed');
            expect(indexResult.indexedFiles).toBeGreaterThan(0);

            // Step 3: Verify indexed state
            expect(await context.hasIndex(tmpDir)).toBe(true);

            // Step 4: Search for code
            const searchResults = await context.semanticSearch(tmpDir, 'authentication', 3);
            expect(searchResults.length).toBeGreaterThan(0);

            // Step 5: Clear the index
            await context.clearIndex(tmpDir);

            // Step 6: Verify cleared state
            expect(await context.hasIndex(tmpDir)).toBe(false);

            // Step 7: Search should return empty
            const clearedResults = await context.semanticSearch(tmpDir, 'authentication', 3);
            expect(clearedResults).toEqual([]);
        }, 120000);
    });
});
