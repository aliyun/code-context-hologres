# Local Development and Claude Code Integration Guide

This guide explains how to start the MCP service via local build and integrate it with Claude Code when the npm package has not been published yet.

## 1. Prerequisites

| Dependency | Version Requirement | Notes |
|------------|---------------------|-------|
| Node.js | `>=20.0.0` and `<24.0.0` | Incompatible with v24+ |
| pnpm | `>=10.0.0` | Package manager |
| Hologres Instance | — | Requires an accessible Hologres vector database |
| Embedding API Key | — | OpenAI, VoyageAI, Gemini, or Ollama |

Verify your environment:

```bash
node --version    # Should output v20.x ~ v23.x
pnpm --version    # Should output >=10.0.0
```

## 2. Local Build

```bash
# Clone the repository
git clone https://github.com/aliyun/code-context-hologres.git
cd code-context-hologres

# Install dependencies
pnpm install

# Build only the MCP package (recommended, faster)
pnpm build:mcp

# Or build all packages
pnpm build
```

After a successful build, `packages/mcp/dist/index.js` will be generated as the MCP service entry point.

## 3. Environment Variable Configuration

Environment variable loading priority: **Process environment variables** > **`~/.context/.env`** > **Code default values**

### Recommended: Global Configuration File

```bash
mkdir -p ~/.context
```

Create `~/.context/.env` file and fill in:

```bash
# Embedding Configuration
EMBEDDING_PROVIDER=OpenAI
EMBEDDING_MODEL=text-embedding-3-small
OPENAI_API_KEY=sk-your-openai-api-key
# OPENAI_BASE_URL=https://api.openai.com/v1  # Optional, custom endpoint

# Hologres Vector Database Configuration
HOLOGRES_HOST=your-instance.hologres.aliyuncs.com
HOLOGRES_PORT=80
HOLOGRES_DATABASE=your-database-name
HOLOGRES_USER=your-access-id
HOLOGRES_PASSWORD=your-access-secret
```

### Environment Variable Description

#### Required Variables (Embedding)

| Variable | Description | Example |
|----------|-------------|---------|
| `OPENAI_API_KEY` | OpenAI API Key | `sk-...` |
| `EMBEDDING_PROVIDER` | Embedding service provider | `OpenAI`, `VoyageAI`, `Gemini`, `Ollama`, `DashScope` |
| `EMBEDDING_MODEL` | Embedding model name | `text-embedding-3-small` |

#### Required Variables (Hologres)

| Variable | Description | Default |
|----------|-------------|---------|
| `HOLOGRES_HOST` | Hologres host address | None (required) |
| `HOLOGRES_PORT` | Port | `80` |
| `HOLOGRES_DATABASE` | Database name | None (required) |
| `HOLOGRES_USER` | Username / Access ID | None (required) |
| `HOLOGRES_PASSWORD` | Password / Access Secret | None (required) |

#### Optional Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `OPENAI_BASE_URL` | Custom OpenAI endpoint | `https://api.openai.com/v1` |
| `EMBEDDING_BATCH_SIZE` | Embedding batch size | `100` |
| `SPLITTER_TYPE` | Code splitter type | `ast` (or `langchain`) |
| `HYBRID_MODE` | Hybrid search mode (BM25 + vector) | `true` |
| `CUSTOM_EXTENSIONS` | Custom file extensions (comma-separated) | None |
| `CUSTOM_IGNORE_PATTERNS` | Custom ignore patterns (comma-separated) | None |

> For a complete environment variable example, see [`.env.example`](../../.env.example) in the project root directory.

## 4. Starting MCP Service Locally

The MCP service communicates using the **stdio** protocol (standard input/output). After starting, there will be no obvious terminal output, which is normal behavior.

### Method A: Run Compiled Output (Recommended for Integration Testing)

```bash
# Prerequisite: Already executed pnpm build:mcp
node packages/mcp/dist/index.js
```

> **Note**: The MCP package is configured as ES Module (`"type": "module"`), please ensure Node.js version >= 20 for full ESM support.

### Method B: Development Mode (Recommended for Daily Development)

```bash
cd packages/mcp
pnpm dev    # tsx --watch, auto-reload when source code changes
```

Or run TypeScript source directly:

```bash
cd packages/mcp
pnpm start  # tsx src/index.ts
```

## 5. Integrating with Claude Code

### Method 1: CLI Command (Recommended)

**When `~/.context/.env` is configured** (no need to pass environment variables again):

```bash
claude mcp add code-context-hologres \
  -- node /path/to/code-context-hologres/packages/mcp/dist/index.js
```

**When global environment variables are not configured**, pass them via `-e`:

```bash
claude mcp add code-context-hologres \
  -e OPENAI_API_KEY=sk-your-openai-api-key \
  -e HOLOGRES_HOST=your-instance.hologres.aliyuncs.com \
  -e HOLOGRES_PORT=80 \
  -e HOLOGRES_DATABASE=your-database-name \
  -e HOLOGRES_USER=your-access-id \
  -e HOLOGRES_PASSWORD=your-access-secret \
  -- node /path/to/code-context-hologres/packages/mcp/dist/index.js
```

> Replace `/path/to/code-context-hologres` with your actual project path.

### Method 2: JSON Configuration

Edit `~/.claude.json` (global) or `.mcp.json` in the project directory:

```json
{
  "mcpServers": {
    "code-context-hologres": {
      "command": "node",
      "args": ["/path/to/code-context-hologres/packages/mcp/dist/index.js"],
      "env": {
        "OPENAI_API_KEY": "sk-your-openai-api-key",
        "HOLOGRES_HOST": "your-instance.hologres.aliyuncs.com",
        "HOLOGRES_PORT": "80",
        "HOLOGRES_DATABASE": "your-database-name",
        "HOLOGRES_USER": "your-access-id",
        "HOLOGRES_PASSWORD": "your-access-secret"
      }
    }
  }
}
```

> When `~/.context/.env` is configured, the `env` section can be omitted.

### Method 3: Development Mode Integration (No Build Required)

Use tsx to run TypeScript source directly. No need to re-run `pnpm build:mcp` after modifying code:

```bash
claude mcp add code-context-hologres \
  -- npx tsx /path/to/code-context-hologres/packages/mcp/src/index.ts
```

Or the corresponding JSON configuration:

```json
{
  "mcpServers": {
    "code-context-hologres": {
      "command": "npx",
      "args": ["tsx", "/path/to/code-context-hologres/packages/mcp/src/index.ts"]
    }
  }
}
```

## 6. Verifying Integration

After Claude Code successfully loads MCP, the following 4 tools will be available:

| Tool Name | Function |
|-----------|----------|
| `index_codebase` | Index codebase (supports AST / LangChain splitter) |
| `search_code` | Semantic code search (supports BM25 + dense vector hybrid search) |
| `clear_index` | Clear existing index |
| `get_indexing_status` | Query indexing status |

Verification steps:

1. Open Claude Code
2. Input: `Index this codebase`, confirm that the `index_codebase` tool is called correctly
3. After indexing completes, input: `Find functions that handle vector search`, confirm that search results are returned normally

## 7. Development Workflow

### Standard Process (Using Compiled Output)

```
Modify source code → pnpm build:mcp → Restart Claude Code's MCP service → Test
```

### Quick Process (Using tsx Development Mode)

```
Modify source code → Auto-reload → Test directly
```

> When using Method 3 (tsx integration), tsx's `--watch` mode will auto-reload when source code changes, no manual restart required.

## 8. Build Command Quick Reference

| Command | Description |
|---------|-------------|
| `pnpm install` | Install all dependencies |
| `pnpm build` | Build all packages |
| `pnpm build:core` | Build Core package only |
| `pnpm build:mcp` | Build MCP package only |
| `pnpm dev` | All packages enter watch development mode |
| `pnpm dev:mcp` | Watch MCP package only |
| `pnpm lint` | ESLint check |
| `pnpm typecheck` | TypeScript type check |
| `pnpm clean` | Clean all build outputs |

## 9. Local Testing Methods

### 9.1 Code Quality Checks (No External Services Required)

```bash
pnpm lint         # ESLint check all packages
pnpm lint:fix     # Auto-fix ESLint issues
pnpm typecheck    # TypeScript type check
```

### 9.2 Core Package Unit Tests

The Core package (`packages/core`) uses Jest + ts-jest as the testing framework, with 385+ unit test cases configured.

#### Running Test Commands

```bash
cd packages/core

# Run all tests
pnpm test

# Watch mode (auto-rerun on file changes)
pnpm test:watch

# Generate coverage report
pnpm test:coverage
```

#### Test Coverage

| Module | Coverage | Description |
|--------|----------|-------------|
| `embedding/` | ~96% | OpenAI, VoyageAI, Gemini, Ollama embedding |
| `splitter/` | ~97% | AST splitter, LangChain splitter |
| `vectordb/` | ~93% | Hologres vector database, filter parser |
| `sync/` | ~80% | MerkleDAG, file synchronizer |
| `utils/` | 100% | Environment variable management |
| `context.ts` | ~47% | Core Context class |

#### Test File Structure

```
packages/core/src/__tests__/
├── embedding/
│   ├── base-embedding.test.ts
│   ├── openai-embedding.test.ts
│   ├── voyageai-embedding.test.ts
│   ├── ollama-embedding.test.ts
│   └── gemini-embedding.test.ts
├── splitter/
│   ├── ast-splitter.test.ts
│   └── langchain-splitter.test.ts
├── sync/
│   ├── merkle.test.ts
│   └── synchronizer.test.ts
├── utils/
│   └── env-manager.test.ts
├── vectordb/
│   ├── hologres-vectordb.test.ts
│   └── hologres-filter-parser.test.ts
└── context.test.ts
```

#### Coverage Report

After running `pnpm test:coverage`, the coverage report will be generated in `packages/core/coverage/` directory:

- `coverage/lcov-report/index.html` - Visual HTML report
- `coverage/lcov.info` - LCOV format report (can be used for CI integration)

> **Note**: Some tests require mocking external dependencies (such as tree-sitter native modules), which are pre-configured in the test files.

### 9.3 Core Package Integration Tests

Integration tests connect to real Hologres database and DashScope Embedding service to verify end-to-end functionality. Test files are located in `packages/core/src/__tests__/integration/`.

#### Prerequisites

The following environment variables need to be set (tests will be skipped automatically if not set):

```bash
export EMBEDDING_PROVIDER=OpenAI
export EMBEDDING_MODEL=text-embedding-v4
export EMBEDDING_BATCH_SIZE=10
export OPENAI_API_KEY=your-api-key
export OPENAI_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1
export HOLOGRES_HOST=your-instance.hologres.aliyuncs.com
export HOLOGRES_PORT=80
export HOLOGRES_DATABASE=your-database
export HOLOGRES_USER=your-access-id
export HOLOGRES_PASSWORD=your-access-secret
```

#### Running Test Commands

```bash
cd packages/core

# Run all integration tests (serial execution)
pnpm test:integration
```

#### Test Coverage

| Test File | Coverage |
|-----------|----------|
| `hologres-vectordb.integration.test.ts` | All database operations: collection create/delete, document insert/query/delete, vector search, hybrid search |
| `embedding.integration.test.ts` | Embedding generation: single/batch generation, dimension detection, vector semantic quality verification |
| `context.integration.test.ts` | Context end-to-end flow: codebase indexing, semantic search, incremental re-indexing, index cleanup |
| `mcp-tools.integration.test.ts` | MCP tool equivalent functionality: index/search/status/clear complete workflow |

#### Test File Structure

```
packages/core/src/__tests__/integration/
├── setup.ts                                    # Common utilities (DB connection, Embedding instance)
├── hologres-vectordb.integration.test.ts       # Database operations integration tests
├── embedding.integration.test.ts               # Embedding integration tests
├── context.integration.test.ts                 # Context end-to-end integration tests
└── mcp-tools.integration.test.ts               # MCP tools integration tests
```

> **Note**: Integration tests use a separate Jest configuration `jest.integration.config.ts`, completely isolated from unit tests. Each test creates a unique database collection and automatically cleans up after the test ends.

### 9.4 End-to-End Testing (Python-TypeScript Bridge)

Requires a real Hologres instance and OpenAI API key, as well as Python 3.10+ environment.

```bash
cd python
python test_endtoend.py
```

This test execution flow:

1. Create OpenAI embedding instance
2. Create Hologres vector database instance
3. Initialize Context instance
4. Check existing indexes
5. Index `packages/core/src` codebase
6. Execute semantic search queries
7. Return detailed search results and statistics

### 9.5 MCP Evaluation Benchmark Testing

The evaluation framework is located in the `evaluation/` directory, using Python + uv to manage dependencies.

```bash
cd evaluation
uv sync && source .venv/bin/activate

# Set required environment variables
# OpenAI API Key (for LLM)
export OPENAI_API_KEY=your_openai_api_key

# Hologres configuration (for vector database)
export HOLOGRES_HOST=your_hologres_host
export HOLOGRES_PORT=80  # 80
export HOLOGRES_DATABASE=context_db
export HOLOGRES_USER=your_user
export HOLOGRES_PASSWORD=your_password

# Embedding model configuration
export EMBEDDING_PROVIDER=OpenAI
export EMBEDDING_MODEL=text-embedding-v4
export EMBEDDING_BATCH_SIZE=10
export OPENAI_BASE_URL=xxxx

# GitHub Token (for automatic repository cloning)
export GITHUB_TOKEN=your_github_token

# Delete history records
rm -rf retrieval_results_both
rm -rf retrieval_results_grep

# Generate test dataset
python generate_subset_json.py

# Run benchmark test (grep only)
python run_evaluation.py --retrieval_types grep --output_dir retrieval_results_grep --llm_model model_name

# Run enhanced test (Claude Context MCP + grep)
python run_evaluation.py --retrieval_types cc,grep --output_dir retrieval_results_both --llm_model model_name

# Analyze and plot results
python analyze_and_plot_mcp_efficiency.py
```

### 9.6 VSCode Extension Testing

```bash
cd packages/vscode-extension
pnpm webpack:dev   # Development build (Webpack watch mode)
pnpm webpack       # Production build
pnpm package       # Package as .vsix file
```

Testing in VSCode: Press **F5** to start debug mode, verify extension functionality in the newly opened window.

### 9.7 Chrome Extension Testing

```bash
cd packages/chrome-extension
pnpm dev           # Development mode (Webpack watch)
pnpm build         # Production build
pnpm proxy         # Start proxy server (for development)
```

Testing in Chrome:

1. Open `chrome://extensions/`
2. Enable "Developer mode"
3. Click "Load unpacked"
4. Select `packages/chrome-extension/dist` directory

## 10. Test Scenario Quick Reference

| Scenario | Command | Notes |
|----------|---------|-------|
| Code quality check | `pnpm lint && pnpm typecheck` | No external services required |
| Core unit tests | `cd packages/core && pnpm test` | 385+ test cases |
| Core integration tests | `cd packages/core && pnpm test:integration` | Requires Hologres + DashScope key |
| Core coverage report | `cd packages/core && pnpm test:coverage` | Generates HTML report |
| End-to-end tests | `cd python && python test_endtoend.py` | Requires Hologres + OpenAI key |
| MCP evaluation | `cd evaluation && python run_evaluation.py` | Requires GitHub Token |
| VSCode extension development | `cd packages/vscode-extension && pnpm webpack:dev` | F5 to start debugging |
| Chrome extension development | `cd packages/chrome-extension && pnpm dev` | Manually load to Chrome |
| MCP service development | `cd packages/mcp && pnpm dev` | tsx watch mode |

## 11. Frequently Asked Questions

### Node.js Version Incompatible

```
Error: Unsupported Node.js version
```

Use nvm to switch to a compatible version:

```bash
nvm install 23
nvm use 23
```

### Cannot Connect to Hologres

- Check if `HOLOGRES_HOST` is correct
- Verify that the Hologres instance is running
- Check network and firewall rules

### OpenAI API Key Invalid

- Verify that `OPENAI_API_KEY` starts with `sk-`
- Confirm the key has not expired or been revoked
- Check OpenAI account balance

### No Output After MCP Service Starts

This is normal. MCP uses stdio protocol for communication, all log output is redirected to stderr and will not be displayed in the terminal. You can verify the service is running normally by calling MCP tools through Claude Code.
