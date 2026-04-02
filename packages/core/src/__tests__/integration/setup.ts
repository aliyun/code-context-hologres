/**
 * Integration Test Setup Utilities
 * 
 * Provides common utilities for integration tests that connect to real
 * Hologres database and DashScope embedding service.
 */

import { HologresVectorDatabase, HologresConfig } from '../../vectordb/hologres-vectordb';
import { OpenAIEmbedding, OpenAIEmbeddingConfig } from '../../embedding/openai-embedding';
import { DashScopeEmbedding, DashScopeEmbeddingConfig } from '../../embedding/dashscope-embedding';
import { Context, ContextConfig } from '../../context';

// ─────────────────────────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────────────────────────

/** Test repo URL prefix for integration tests */
export const TEST_REPO_PREFIX = 'test-integration://';

// ─────────────────────────────────────────────────────────────────────────────
// Unique Name Generators
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Generate a unique test collection name to avoid conflicts between test runs
 * @param prefix - A descriptive prefix for the collection name
 * @returns A unique collection name like "test_prefix_1234567890_abc"
 */
export function getTestCollectionName(prefix: string): string {
    const timestamp = Date.now();
    const randomSuffix = Math.random().toString(36).substring(2, 8);
    // Ensure the name starts with a letter and only contains valid SQL identifier chars
    const safePrefix = prefix.replace(/[^a-zA-Z0-9_]/g, '_');
    return `test_${safePrefix}_${timestamp}_${randomSuffix}`;
}

/**
 * Generate a unique test repository URL
 * @param prefix - A descriptive prefix for the repo URL
 * @returns A unique repo URL like "test-integration://prefix_1234567890_abc"
 */
export function getTestRepoUrl(prefix: string): string {
    const timestamp = Date.now();
    const randomSuffix = Math.random().toString(36).substring(2, 8);
    return `${TEST_REPO_PREFIX}${prefix}_${timestamp}_${randomSuffix}`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Environment Helpers
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Check if required environment variables are available for integration tests.
 * Call this at the beginning of integration test files.
 * 
 * @example
 * ```typescript
 * describe('My Integration Test', () => {
 *     skipIfNoEnv();
 *     
 *     it('should work', async () => {
 *         // ...
 *     });
 * });
 * ```
 */
export function skipIfNoEnv(): void {
    const hologresHost = process.env.HOLOGRES_HOST;
    const openaiApiKey = process.env.OPENAI_API_KEY;

    if (!hologresHost || !openaiApiKey) {
        const missing: string[] = [];
        if (!hologresHost) missing.push('HOLOGRES_HOST');
        if (!openaiApiKey) missing.push('OPENAI_API_KEY');

        // Use test.skip to mark all tests in the current describe block as skipped
        test.skip(`Skipping integration tests: missing env vars: ${missing.join(', ')}`, () => {});
        
        // Also provide a way to check in beforeAll/beforeEach
        throw new Error(`Integration test environment not configured. Missing: ${missing.join(', ')}`);
    }
}

/**
 * Check if environment is configured (non-throwing version)
 * @returns true if all required env vars are set
 */
export function isEnvConfigured(): boolean {
    return !!(process.env.HOLOGRES_HOST && process.env.OPENAI_API_KEY);
}

/**
 * Check if DashScope environment variables are available for integration tests.
 * Call this at the beginning of DashScope-specific integration test files.
 */
export function skipIfNoDashScopeEnv(): void {
    const hologresHost = process.env.HOLOGRES_HOST;
    const dashscopeApiKey = process.env.DASHSCOPE_API_KEY;

    if (!hologresHost || !dashscopeApiKey) {
        const missing: string[] = [];
        if (!hologresHost) missing.push('HOLOGRES_HOST');
        if (!dashscopeApiKey) missing.push('DASHSCOPE_API_KEY');

        test.skip(`Skipping DashScope integration tests: missing env vars: ${missing.join(', ')}`, () => {});
        throw new Error(`DashScope integration test environment not configured. Missing: ${missing.join(', ')}`);
    }
}

/**
 * Check if DashScope environment is configured (non-throwing version)
 * @returns true if all required DashScope env vars are set
 */
export function isDashScopeEnvConfigured(): boolean {
    return !!(process.env.HOLOGRES_HOST && process.env.DASHSCOPE_API_KEY);
}

// ─────────────────────────────────────────────────────────────────────────────
// Database Factory
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Create a HologresVectorDatabase instance connected to the real Hologres service.
 * Uses environment variables for configuration.
 * 
 * Environment variables:
 * - HOLOGRES_HOST (required)
 * - HOLOGRES_PORT (optional, default: 80)
 * - HOLOGRES_DATABASE (optional, default: context_db)
 * - HOLOGRES_USER (required)
 * - HOLOGRES_PASSWORD (required)
 * 
 * @returns Promise resolving to configured HologresVectorDatabase instance
 * @throws Error if required environment variables are not set
 */
export async function createTestDB(): Promise<HologresVectorDatabase> {
    const host = process.env.HOLOGRES_HOST;
    const user = process.env.HOLOGRES_USER;
    const password = process.env.HOLOGRES_PASSWORD;

    if (!host) {
        throw new Error('HOLOGRES_HOST environment variable is required');
    }
    if (!user) {
        throw new Error('HOLOGRES_USER environment variable is required');
    }
    if (!password) {
        throw new Error('HOLOGRES_PASSWORD environment variable is required');
    }

    const config: HologresConfig = {
        host,
        port: parseInt(process.env.HOLOGRES_PORT || '80', 10),
        database: process.env.HOLOGRES_DATABASE || 'context_db',
        user,
        password,
    };

    // HologresVectorDatabase constructor automatically initializes connection
    const db = new HologresVectorDatabase(config);
    
    // Wait for initialization to complete
    // The constructor starts async initialization, we need to wait for it
    // by calling a method that ensures initialization is complete
    await db.listCollections();

    return db;
}

// ─────────────────────────────────────────────────────────────────────────────
// Embedding Factory
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Create an OpenAIEmbedding instance connected to DashScope compatible endpoint.
 * Uses environment variables for configuration.
 * 
 * Environment variables:
 * - OPENAI_API_KEY (required)
 * - OPENAI_BASE_URL (optional, default: https://dashscope.aliyuncs.com/compatible-mode/v1)
 * - EMBEDDING_MODEL (optional, default: text-embedding-v4)
 * 
 * @returns Configured OpenAIEmbedding instance
 * @throws Error if OPENAI_API_KEY is not set
 */
export function createTestEmbedding(): OpenAIEmbedding {
    const apiKey = process.env.OPENAI_API_KEY;

    if (!apiKey) {
        throw new Error('OPENAI_API_KEY environment variable is required');
    }

    const config: OpenAIEmbeddingConfig = {
        apiKey,
        baseURL: process.env.OPENAI_BASE_URL || 'https://dashscope.aliyuncs.com/compatible-mode/v1',
        model: process.env.EMBEDDING_MODEL || 'text-embedding-v4',
    };

    return new OpenAIEmbedding(config);
}

// ─────────────────────────────────────────────────────────────────────────────
// Context Factory
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Create a complete Context instance with real Hologres database and DashScope embedding.
 * Useful for end-to-end integration testing.
 * 
 * @returns Promise resolving to object containing Context and underlying database
 */
export async function createTestContext(): Promise<{ context: Context; db: HologresVectorDatabase }> {
    const db = await createTestDB();
    const embedding = createTestEmbedding();

    const config: ContextConfig = {
        vectorDatabase: db,
        embedding,
    };

    const context = new Context(config);

    return { context, db };
}

// ─────────────────────────────────────────────────────────────────────────────
// DashScope Embedding Factory
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Create a DashScopeEmbedding instance using DashScope-specific environment variables.
 *
 * Environment variables:
 * - DASHSCOPE_API_KEY (required)
 * - DASHSCOPE_BASE_URL (optional, defaults to DASHSCOPE_DEFAULT_BASE_URL)
 * - EMBEDDING_MODEL (optional, default: text-embedding-v4)
 *
 * @returns Configured DashScopeEmbedding instance
 * @throws Error if DASHSCOPE_API_KEY is not set
 */
export function createDashScopeEmbedding(): DashScopeEmbedding {
    const apiKey = process.env.DASHSCOPE_API_KEY;

    if (!apiKey) {
        throw new Error('DASHSCOPE_API_KEY environment variable is required');
    }

    const config: DashScopeEmbeddingConfig = {
        apiKey,
        model: process.env.EMBEDDING_MODEL || 'text-embedding-v4',
    };

    if (process.env.DASHSCOPE_BASE_URL) {
        config.baseURL = process.env.DASHSCOPE_BASE_URL;
    }

    return new DashScopeEmbedding(config);
}

// ─────────────────────────────────────────────────────────────────────────────
// DashScope Context Factory
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Create a complete Context instance with DashScopeEmbedding and Hologres database.
 * Useful for end-to-end integration testing of the DashScope provider path.
 *
 * @returns Promise resolving to object containing Context, DashScopeEmbedding, and database
 */
export async function createDashScopeTestContext(): Promise<{
    context: Context;
    embedding: DashScopeEmbedding;
    db: HologresVectorDatabase;
}> {
    const db = await createTestDB();
    const embedding = createDashScopeEmbedding();

    const config: ContextConfig = {
        vectorDatabase: db,
        embedding,
    };

    const context = new Context(config);

    return { context, embedding, db };
}

// ─────────────────────────────────────────────────────────────────────────────
// Cleanup Utilities
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Clean up a test collection by dropping the table.
 * Safe to call even if collection doesn't exist.
 * 
 * @param db - HologresVectorDatabase instance
 * @param collectionName - Name of the collection to clean up
 */
export async function cleanupTestCollection(
    db: HologresVectorDatabase,
    collectionName: string
): Promise<void> {
    try {
        const exists = await db.hasCollection(collectionName);
        if (exists) {
            await db.dropCollection(collectionName);
            console.log(`[IntegrationTest] Cleaned up collection: ${collectionName}`);
        }
    } catch (error) {
        // Ignore errors during cleanup - collection might not exist
        console.warn(`[IntegrationTest] Failed to cleanup collection ${collectionName}:`, error);
    }
}

/**
 * Clean up multiple test collections
 * 
 * @param db - HologresVectorDatabase instance
 * @param collectionNames - Array of collection names to clean up
 */
export async function cleanupTestCollections(
    db: HologresVectorDatabase,
    collectionNames: string[]
): Promise<void> {
    for (const name of collectionNames) {
        await cleanupTestCollection(db, name);
    }
}
