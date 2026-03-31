# Python → TypeScript Code Context Bridge

A simple utility to call TypeScript Code Context methods from Python.

## What's This?

This directory contains a basic bridge that allows you to run Code Context TypeScript functions from Python scripts. It's not a full SDK - just a simple way to test and use the TypeScript codebase from Python.

## Files

- `ts_executor.py` - Executes TypeScript methods from Python
- `test_context.ts` - TypeScript test script with Code Context workflow
- `test_endtoend.py` - Python script that calls the TypeScript test

## Prerequisites

```bash
# Make sure you have Node.js dependencies installed
cd .. && pnpm install

# Set your OpenAI API key (required for actual indexing)
export OPENAI_API_KEY="your-openai-api-key"
# Optional: Override OpenAI-compatible endpoint and embedding settings
# Custom API base URL
export OPENAI_BASE_URL="https://your-custom-endpoint/v1"
# Embedding provider (default: OpenAI)  
export EMBEDDING_PROVIDER=OpenAI
# Embedding model name          
export EMBEDDING_MODEL="text-embedding-3-small"
# Number of texts per embedding request     
export EMBEDDING_BATCH_SIZE=10

# Set Hologres connection details
export HOLOGRES_HOST="your-hologres-host"
export HOLOGRES_PORT="80"
export HOLOGRES_DATABASE="your-database"
export HOLOGRES_USER="your-access-id"
export HOLOGRES_PASSWORD="your-access-secret"
```

## Quick Usage

```bash
# Run the end-to-end test
python test_endtoend.py
```

This will:
1. Create embeddings using OpenAI
2. Connect to Hologres vector database  
3. Index the `packages/core/src` codebase
4. Perform a semantic search
5. Show results

## Manual Usage

```python
from ts_executor import TypeScriptExecutor

executor = TypeScriptExecutor()
result = executor.call_method(
    './test_context.ts',
    'testContextEndToEnd',
    {
        'openaiApiKey': 'sk-your-key',
        'hologresHost': 'your-hologres-host',
        'hologresPort': 80,
        'hologresDatabase': 'your-database',
        'hologresUser': 'your-access-id',
        'hologresPassword': 'your-access-secret',
        'codebasePath': '../packages/core/src',
        'searchQuery': 'vector database configuration'
    }
)

print(result)
```
## How It Works

1. `ts_executor.py` creates temporary TypeScript wrapper files
2. Runs them with `ts-node` 
3. Captures JSON output and returns to Python
4. Supports async functions and complex parameters

That's it! This is just a simple bridge for testing purposes.
