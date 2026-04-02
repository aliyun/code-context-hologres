import { envManager } from "code-context-core-hologres";

export interface ContextMcpConfig {
    name: string;
    version: string;
    // Embedding provider configuration
    embeddingProvider: 'OpenAI' | 'VoyageAI' | 'Gemini' | 'Ollama' | 'DashScope';
    embeddingModel: string;
    // Provider-specific API keys
    openaiApiKey?: string;
    openaiBaseUrl?: string;
    voyageaiApiKey?: string;
    geminiApiKey?: string;
    geminiBaseUrl?: string;
    // Ollama configuration
    ollamaModel?: string;
    ollamaHost?: string;
    // DashScope configuration
    dashscopeApiKey?: string;
    dashscopeBaseUrl?: string;
    // Hologres configuration
    hologresHost?: string;
    hologresPort?: number;
    hologresDatabase?: string;
    hologresUser?: string;
    hologresPassword?: string;
}

// Legacy format (v1) - for backward compatibility
export interface CodebaseSnapshotV1 {
    indexedCodebases: string[];
    indexingCodebases: string[] | Record<string, number>;  // Array (legacy) or Map of codebase path to progress percentage
    lastUpdated: string;
}

// New format (v2) - structured with codebase information

// Base interface for common fields
interface CodebaseInfoBase {
    lastUpdated: string;
}

// Indexing state - when indexing is in progress
export interface CodebaseInfoIndexing extends CodebaseInfoBase {
    status: 'indexing';
    indexingPercentage: number;  // Current progress percentage
}

// Indexed state - when indexing completed successfully
export interface CodebaseInfoIndexed extends CodebaseInfoBase {
    status: 'indexed';
    indexedFiles: number;        // Number of files indexed
    totalChunks: number;         // Total number of chunks generated
    indexStatus: 'completed' | 'limit_reached';  // Status from indexing result
}

// Index failed state - when indexing failed
export interface CodebaseInfoIndexFailed extends CodebaseInfoBase {
    status: 'indexfailed';
    errorMessage: string;        // Error message from the failure
    lastAttemptedPercentage?: number;  // Progress when failure occurred
}

// Union type for all codebase information states
export type CodebaseInfo = CodebaseInfoIndexing | CodebaseInfoIndexed | CodebaseInfoIndexFailed;

export interface CodebaseSnapshotV2 {
    formatVersion: 'v2';
    codebases: Record<string, CodebaseInfo>;  // codebasePath -> CodebaseInfo
    lastUpdated: string;
}

// Union type for all supported formats
export type CodebaseSnapshot = CodebaseSnapshotV1 | CodebaseSnapshotV2;

// Helper function to get default model for each provider
export function getDefaultModelForProvider(provider: string): string {
    switch (provider) {
        case 'OpenAI':
            return 'text-embedding-3-small';
        case 'VoyageAI':
            return 'voyage-code-3';
        case 'Gemini':
            return 'gemini-embedding-001';
        case 'Ollama':
            return 'nomic-embed-text';
        case 'DashScope':
            return 'text-embedding-v4';
        default:
            return 'text-embedding-3-small';
    }
}

// Helper function to get embedding model with provider-specific environment variable priority
export function getEmbeddingModelForProvider(provider: string): string {
    switch (provider) {
        case 'Ollama':
            // For Ollama, prioritize OLLAMA_MODEL over EMBEDDING_MODEL for backward compatibility
            const ollamaModel = envManager.get('OLLAMA_MODEL') || envManager.get('EMBEDDING_MODEL') || getDefaultModelForProvider(provider);
            console.log(`[DEBUG] 🎯 Ollama model selection: OLLAMA_MODEL=${envManager.get('OLLAMA_MODEL') || 'NOT SET'}, EMBEDDING_MODEL=${envManager.get('EMBEDDING_MODEL') || 'NOT SET'}, selected=${ollamaModel}`);
            return ollamaModel;
        case 'OpenAI':
        case 'VoyageAI':
        case 'Gemini':
        case 'DashScope':
        default:
            // For all other providers, use EMBEDDING_MODEL or default
            const selectedModel = envManager.get('EMBEDDING_MODEL') || getDefaultModelForProvider(provider);
            console.log(`[DEBUG] 🎯 ${provider} model selection: EMBEDDING_MODEL=${envManager.get('EMBEDDING_MODEL') || 'NOT SET'}, selected=${selectedModel}`);
            return selectedModel;
    }
}

export function createMcpConfig(): ContextMcpConfig {
    // Debug: Print all environment variables related to Context
    console.log(`[DEBUG] 🔍 Environment Variables Debug:`);
    console.log(`[DEBUG]   EMBEDDING_PROVIDER: ${envManager.get('EMBEDDING_PROVIDER') || 'NOT SET'}`);
    console.log(`[DEBUG]   EMBEDDING_MODEL: ${envManager.get('EMBEDDING_MODEL') || 'NOT SET'}`);
    console.log(`[DEBUG]   OLLAMA_MODEL: ${envManager.get('OLLAMA_MODEL') || 'NOT SET'}`);
    console.log(`[DEBUG]   GEMINI_API_KEY: ${envManager.get('GEMINI_API_KEY') ? 'SET (length: ' + envManager.get('GEMINI_API_KEY')!.length + ')' : 'NOT SET'}`);
    console.log(`[DEBUG]   OPENAI_API_KEY: ${envManager.get('OPENAI_API_KEY') ? 'SET (length: ' + envManager.get('OPENAI_API_KEY')!.length + ')' : 'NOT SET'}`);
    console.log(`[DEBUG]   HOLOGRES_HOST: ${envManager.get('HOLOGRES_HOST') || 'NOT SET'}`);
    console.log(`[DEBUG]   NODE_ENV: ${envManager.get('NODE_ENV') || 'NOT SET'}`);

    const config: ContextMcpConfig = {
        name: envManager.get('MCP_SERVER_NAME') || "Context MCP Server",
        version: envManager.get('MCP_SERVER_VERSION') || "1.0.0",
        // Embedding provider configuration
        embeddingProvider: (envManager.get('EMBEDDING_PROVIDER') as 'OpenAI' | 'VoyageAI' | 'Gemini' | 'Ollama' | 'DashScope') || 'OpenAI',
        embeddingModel: getEmbeddingModelForProvider(envManager.get('EMBEDDING_PROVIDER') || 'OpenAI'),
        // Provider-specific API keys
        openaiApiKey: envManager.get('OPENAI_API_KEY'),
        openaiBaseUrl: envManager.get('OPENAI_BASE_URL'),
        voyageaiApiKey: envManager.get('VOYAGEAI_API_KEY'),
        geminiApiKey: envManager.get('GEMINI_API_KEY'),
        geminiBaseUrl: envManager.get('GEMINI_BASE_URL'),
        // Ollama configuration
        ollamaModel: envManager.get('OLLAMA_MODEL'),
        ollamaHost: envManager.get('OLLAMA_HOST'),
        // DashScope configuration
        dashscopeApiKey: envManager.get('DASHSCOPE_API_KEY'),
        dashscopeBaseUrl: envManager.get('DASHSCOPE_BASE_URL'),
        // Hologres configuration
        hologresHost: envManager.get('HOLOGRES_HOST'),
        hologresPort: envManager.get('HOLOGRES_PORT') ? parseInt(envManager.get('HOLOGRES_PORT')!, 10) : undefined,
        hologresDatabase: envManager.get('HOLOGRES_DATABASE'),
        hologresUser: envManager.get('HOLOGRES_USER'),
        hologresPassword: envManager.get('HOLOGRES_PASSWORD'),
    };

    return config;
}

export function logConfigurationSummary(config: ContextMcpConfig): void {
    // Log configuration summary before starting server
    console.log(`[MCP] 🚀 Starting Context MCP Server`);
    console.log(`[MCP] Configuration Summary:`);
    console.log(`[MCP]   Server: ${config.name} v${config.version}`);
    console.log(`[MCP]   Embedding Provider: ${config.embeddingProvider}`);
    console.log(`[MCP]   Embedding Model: ${config.embeddingModel}`);
    console.log(`[MCP]   Vector DB Backend: Hologres`);
    console.log(`[MCP]   Hologres Host: ${config.hologresHost || '[Not configured]'}`);
    console.log(`[MCP]   Hologres Port: ${config.hologresPort || 80}`);
    console.log(`[MCP]   Hologres Database: ${config.hologresDatabase || '[Not configured]'}`);
    console.log(`[MCP]   Hologres User: ${config.hologresUser ? '✅ Configured' : '❌ Missing'}`);
    console.log(`[MCP]   Hologres Password: ${config.hologresPassword ? '✅ Configured' : '❌ Missing'}`);
    // Log provider-specific configuration without exposing sensitive data
    switch (config.embeddingProvider) {
        case 'OpenAI':
            console.log(`[MCP]   OpenAI API Key: ${config.openaiApiKey ? '✅ Configured' : '❌ Missing'}`);
            if (config.openaiBaseUrl) {
                console.log(`[MCP]   OpenAI Base URL: ${config.openaiBaseUrl}`);
            }
            break;
        case 'VoyageAI':
            console.log(`[MCP]   VoyageAI API Key: ${config.voyageaiApiKey ? '✅ Configured' : '❌ Missing'}`);
            break;
        case 'Gemini':
            console.log(`[MCP]   Gemini API Key: ${config.geminiApiKey ? '✅ Configured' : '❌ Missing'}`);
            if (config.geminiBaseUrl) {
                console.log(`[MCP]   Gemini Base URL: ${config.geminiBaseUrl}`);
            }
            break;
        case 'Ollama':
            console.log(`[MCP]   Ollama Host: ${config.ollamaHost || 'http://127.0.0.1:11434'}`);
            console.log(`[MCP]   Ollama Model: ${config.embeddingModel}`);
            break;
        case 'DashScope':
            console.log(`[MCP]   DashScope API Key: ${config.dashscopeApiKey ? '✅ Configured' : '❌ Missing'}`);
            if (config.dashscopeBaseUrl) {
                console.log(`[MCP]   DashScope Base URL: ${config.dashscopeBaseUrl}`);
            }
            break;
    }

    console.log(`[MCP] 🔧 Initializing server components...`);
}

/**
 * Sync configuration constants
 */
export const SYNC_CONFIG = {
    /** Initial sync delay after server startup (ms) */
    initialDelay: 5000,
    /** Periodic sync interval (ms) */
    syncInterval: 5 * 60 * 1000, // 5 minutes
} as const;

/**
 * Indexing configuration constants
 */
export const INDEXING_CONFIG = {
    /** Progress save interval during indexing (ms) */
    progressSaveInterval: 2000,
    /** Cloud sync minimum interval (ms) */
    cloudSyncMinInterval: 30000, // 30 seconds
} as const;

export function showHelpMessage(): void {
    console.log(`
Context MCP Server

Usage: npx code-context-mcp-hologres@latest [options]

Options:
  --help, -h                          Show this help message

Environment Variables:
  MCP_SERVER_NAME         Server name
  MCP_SERVER_VERSION      Server version
  
  Embedding Provider Configuration:
  EMBEDDING_PROVIDER      Embedding provider: OpenAI, VoyageAI, Gemini, Ollama, DashScope (default: OpenAI)
  EMBEDDING_MODEL         Embedding model name (works for all providers)
  
  Provider-specific API Keys:
  OPENAI_API_KEY          OpenAI API key (required for OpenAI provider)
  OPENAI_BASE_URL         OpenAI API base URL (optional, for custom endpoints)
  VOYAGEAI_API_KEY        VoyageAI API key (required for VoyageAI provider)
  GEMINI_API_KEY          Google AI API key (required for Gemini provider)
  GEMINI_BASE_URL         Gemini API base URL (optional, for custom endpoints)
  
  Ollama Configuration:
  OLLAMA_HOST             Ollama server host (default: http://127.0.0.1:11434)
  OLLAMA_MODEL            Ollama model name (alternative to EMBEDDING_MODEL for Ollama)

  DashScope Configuration:
  DASHSCOPE_API_KEY       DashScope (阿里云百炼) API key (required for DashScope provider)
  DASHSCOPE_BASE_URL      DashScope API base URL (optional, default: https://dashscope.aliyuncs.com/compatible-mode/v1)

  Hologres Configuration:
  HOLOGRES_HOST           Hologres instance hostname (required)
  HOLOGRES_PORT           Hologres instance port (default: 80)
  HOLOGRES_DATABASE       Hologres database name (required)
  HOLOGRES_USER           Hologres user / AccessKey ID (required)
  HOLOGRES_PASSWORD       Hologres password / AccessKey Secret (required)

Examples:
  # Start MCP server with OpenAI (default) and Hologres
  OPENAI_API_KEY=sk-xxx HOLOGRES_HOST=hgpostcn-cn-xxx.hologres.aliyuncs.com HOLOGRES_PORT=80 HOLOGRES_DATABASE=mydb HOLOGRES_USER=access_id HOLOGRES_PASSWORD=access_secret npx code-context-mcp-hologres@latest
  
  # Start MCP server with VoyageAI and specific model
  EMBEDDING_PROVIDER=VoyageAI VOYAGEAI_API_KEY=pa-xxx EMBEDDING_MODEL=voyage-3-large HOLOGRES_HOST=host HOLOGRES_DATABASE=mydb HOLOGRES_USER=user HOLOGRES_PASSWORD=pass npx code-context-mcp-hologres@latest
  
  # Start MCP server with Gemini
  EMBEDDING_PROVIDER=Gemini GEMINI_API_KEY=xxx HOLOGRES_HOST=host HOLOGRES_DATABASE=mydb HOLOGRES_USER=user HOLOGRES_PASSWORD=pass npx code-context-mcp-hologres@latest
  
  # Start MCP server with Ollama (local embedding)
  EMBEDDING_PROVIDER=Ollama OLLAMA_MODEL=mxbai-embed-large HOLOGRES_HOST=host HOLOGRES_DATABASE=mydb HOLOGRES_USER=user HOLOGRES_PASSWORD=pass npx code-context-mcp-hologres@latest

  # Start MCP server with DashScope (阿里云百炼)
  EMBEDDING_PROVIDER=DashScope DASHSCOPE_API_KEY=sk-xxx EMBEDDING_MODEL=text-embedding-v4 HOLOGRES_HOST=host HOLOGRES_DATABASE=mydb HOLOGRES_USER=user HOLOGRES_PASSWORD=pass npx code-context-mcp-hologres@latest
        `);
} 