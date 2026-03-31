/**
 * Hologres REST Proxy Server for Chrome Extension
 *
 * This server bridges the Chrome extension (which cannot use PostgreSQL wire protocol)
 * with the Hologres database by exposing a REST API.
 *
 * Usage: pnpm --filter chrome-extension proxy
 */

import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import { HologresVectorDatabase, HologresConfig } from 'code-context-core-hologres';

const app = express();
const PORT = process.env.PROXY_PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' }));

// Database connections cache (keyed by connection string)
const dbConnections = new Map<string, HologresVectorDatabase>();

/**
 * Get or create a Hologres database connection based on request headers/body
 */
function getDbConnection(req: Request): HologresVectorDatabase {
    // Extract credentials from Authorization header (Basic auth)
    const authHeader = req.headers['authorization'];
    let user = '';
    let password = '';

    if (authHeader && authHeader.startsWith('Basic ')) {
        const base64Credentials = authHeader.slice(6);
        const credentials = Buffer.from(base64Credentials, 'base64').toString('utf-8');
        const [u, p] = credentials.split(':');
        user = u || '';
        password = p || '';
    }

    // Extract connection info from headers (sent by Chrome extension)
    const database = req.headers['x-hologres-database'] as string || req.body?.database || '';
    const host = req.headers['x-hologres-host'] as string || process.env.HOLOGRES_HOST || req.body?.host || '';
    const port = parseInt(req.headers['x-hologres-port'] as string || process.env.HOLOGRES_PORT || '80', 10);

    if (!user || !password || !database || !host) {
        console.error('[Proxy] Missing credentials:', { hasUser: !!user, hasPassword: !!password, database, host });
        throw new Error('Missing credentials. Please provide Authorization header, X-Hologres-Database, and X-Hologres-Host headers.');
    }

    // Create connection key
    const connKey = `${host}:${port}/${database}/${user}`;

    // Reuse existing connection if available
    if (dbConnections.has(connKey)) {
        return dbConnections.get(connKey)!;
    }

    // Create new connection
    const config: HologresConfig = {
        host,
        port,
        database,
        user,
        password,
        ssl: process.env.HOLOGRES_SSL === 'true',
    };

    console.log(`[Proxy] Creating new connection to ${host}:${port}/${database}`);
    const db = new HologresVectorDatabase(config);
    dbConnections.set(connKey, db);

    return db;
}

// Error handler wrapper
function asyncHandler(fn: (req: Request, res: Response) => Promise<void>) {
    return (req: Request, res: Response, next: NextFunction) => {
        Promise.resolve(fn(req, res)).catch(next);
    };
}

// ─────────────────────────────────────────────────────────────
// Collection Endpoints
// ─────────────────────────────────────────────────────────────

// Create collection
app.post('/api/hologres/collections/create', asyncHandler(async (req: Request, res: Response) => {
    const { collectionName, dimension, description } = req.body;

    if (!collectionName || !dimension) {
        res.status(400).json({ error: 'Missing collectionName or dimension' });
        return;
    }

    const db = getDbConnection(req);
    await db.createCollection(collectionName, dimension, description);

    res.json({ success: true, message: `Collection '${collectionName}' created` });
}));

// Drop collection
app.post('/api/hologres/collections/drop', asyncHandler(async (req: Request, res: Response) => {
    const { collectionName } = req.body;

    if (!collectionName) {
        res.status(400).json({ error: 'Missing collectionName' });
        return;
    }

    const db = getDbConnection(req);
    await db.dropCollection(collectionName);

    res.json({ success: true, message: `Collection '${collectionName}' dropped` });
}));

// Check if collection exists
app.post('/api/hologres/collections/has', asyncHandler(async (req: Request, res: Response) => {
    const { collectionName } = req.body;

    if (!collectionName) {
        res.status(400).json({ error: 'Missing collectionName' });
        return;
    }

    const db = getDbConnection(req);
    const exists = await db.hasCollection(collectionName);

    res.json({ success: true, data: { has: exists } });
}));

// Get collection stats
app.post('/api/hologres/collections/stats', asyncHandler(async (req: Request, res: Response) => {
    const { collectionName } = req.body;

    if (!collectionName) {
        res.status(400).json({ error: 'Missing collectionName' });
        return;
    }

    const db = getDbConnection(req);

    // Query row count from the collection table
    try {
        const results = await db.query(collectionName, '', ['id'], undefined);
        res.json({ success: true, data: { entityCount: results.length } });
    } catch (error) {
        // Collection might not exist
        res.json({ success: true, data: { entityCount: 0 } });
    }
}));

// ─────────────────────────────────────────────────────────────
// Entity Endpoints
// ─────────────────────────────────────────────────────────────

// Insert documents
app.post('/api/hologres/entities/insert', asyncHandler(async (req: Request, res: Response) => {
    const { collectionName, data } = req.body;

    if (!collectionName || !data || !Array.isArray(data)) {
        res.status(400).json({ error: 'Missing collectionName or data array' });
        return;
    }

    // Transform data to VectorDocument format
    const documents = data.map((item: any) => ({
        id: item.id,
        vector: item.vector,
        content: item.content,
        relativePath: item.relativePath,
        startLine: item.startLine,
        endLine: item.endLine,
        fileExtension: item.fileExtension,
        metadata: typeof item.metadata === 'string' ? JSON.parse(item.metadata) : item.metadata,
    }));

    const db = getDbConnection(req);
    await db.insert(collectionName, documents);

    res.json({ success: true, message: `Inserted ${documents.length} documents` });
}));

// Search documents
app.post('/api/hologres/entities/search', asyncHandler(async (req: Request, res: Response) => {
    const { collectionName, vector, limit, outputFields } = req.body;

    if (!collectionName || !vector || !Array.isArray(vector)) {
        res.status(400).json({ error: 'Missing collectionName or vector' });
        return;
    }

    const db = getDbConnection(req);
    const results = await db.search(collectionName, vector, { topK: limit || 10 });

    // Transform results to match expected format
    const responseData = results.map((result) => ({
        id: result.document.id,
        content: result.document.content,
        relativePath: result.document.relativePath,
        startLine: result.document.startLine,
        endLine: result.document.endLine,
        fileExtension: result.document.fileExtension,
        metadata: JSON.stringify(result.document.metadata),
        score: result.score,
    }));

    res.json({ success: true, data: responseData });
}));

// Delete documents
app.post('/api/hologres/entities/delete', asyncHandler(async (req: Request, res: Response) => {
    const { collectionName, ids } = req.body;

    if (!collectionName || !ids || !Array.isArray(ids)) {
        res.status(400).json({ error: 'Missing collectionName or ids array' });
        return;
    }

    const db = getDbConnection(req);
    await db.delete(collectionName, ids);

    res.json({ success: true, message: `Deleted ${ids.length} documents` });
}));

// ─────────────────────────────────────────────────────────────
// Health check
// ─────────────────────────────────────────────────────────────

app.get('/health', (req: Request, res: Response) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Global error handler
app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
    console.error('[Proxy Error]', err);
    res.status(500).json({ error: err.message || 'Internal server error' });
});

// Start server
app.listen(PORT, () => {
    console.log(`
╔════════════════════════════════════════════════════════════╗
║       Hologres REST Proxy Server for Chrome Extension      ║
╠════════════════════════════════════════════════════════════╣
║  Server running at: http://localhost:${PORT}                  ║
║                                                            ║
║  Endpoints:                                                ║
║    POST /api/hologres/collections/create                   ║
║    POST /api/hologres/collections/drop                     ║
║    POST /api/hologres/collections/has                      ║
║    POST /api/hologres/collections/stats                    ║
║    POST /api/hologres/entities/insert                      ║
║    POST /api/hologres/entities/search                      ║
║    POST /api/hologres/entities/delete                      ║
║    GET  /health                                            ║
║                                                            ║
║  Environment variables:                                    ║
║    PROXY_PORT      - Server port (default: 3000)           ║
║    HOLOGRES_HOST   - Hologres host                         ║
║    HOLOGRES_PORT   - Hologres port (default: 80)           ║
║    HOLOGRES_SSL    - Enable SSL (true/false)               ║
╚════════════════════════════════════════════════════════════╝
`);
});
