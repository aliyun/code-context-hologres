# Semantic Code Search VSCode Extension

A code indexing and semantic search VSCode extension powered by [Code Context](https://github.com/aliyun/code-context-hologres).

> 📖 **New to Code Context?** Check out the [main project README](https://github.com/aliyun/code-context-hologres/blob/master/README.md) for an overview and setup instructions.


![img](https://lh7-rt.googleusercontent.com/docsz/AD_4nXdtCtT9Qi6o5mGVoxzX50r8Nb6zDFcjvTQR7WZ-xMbEsHEPPhSYAFVJ7q4-rETzxJ8wy1cyZmU8CmtpNhAU8PGOqVnE2kc2HCn1etDg97Qsh7m89kBjG4ZT7XBgO4Dp7BfFZx7eow?key=qYdFquJrLcfXCUndY-YRBQ)

## Features

- 🔍 **Semantic Search**: Intelligent code search based on semantic understanding, not just keyword matching
- 📁 **Codebase Indexing**: Automatically index entire codebase and build semantic vector database
- 🎯 **Context Search**: Search related code by selecting code snippets
- 🔧 **Multi-platform Support**: Support for OpenAI, VoyageAI, Gemini, Ollama, and DashScope as embedding providers
- 💾 **Vector Storage**: Integrated with Hologres vector database for efficient storage and retrieval

## Requirements

- **VSCode Version**: 1.74.0 or higher

## Installation

### From VS Code Marketplace

1. **Manual Search**:
   - Open Extensions view in VSCode (Ctrl+Shift+X or Cmd+Shift+X on Mac)
   - Search for "Semantic Code Search"
   - Click Install

## Quick Start

### Configuration
The first time you open Code Context, you need to click on Settings icon to configure the relevant options.

#### Embedding Configuration
Configure your embedding provider to convert code into semantic vectors.

**OpenAI Configuration:**
- `Embedding Provider`: Select "OpenAI" from the dropdown
- `Model name`: Choose the embedding model (e.g., `text-embedding-3-small`, `text-embedding-3-large`)
- `OpenAI API key`: Your OpenAI API key for authentication
- `Custom API endpoint URL`: Optional custom endpoint (defaults to `https://api.openai.com/v1`)

**Other Supported Providers:**
- **DashScope (阿里云百炼)**: Alibaba Cloud's high-performance embedding models with text-embedding-v4 as the latest version
  - `Embedding Provider`: Select "DashScope" from the dropdown
  - `Model name`: Choose the embedding model (e.g., `text-embedding-v4`, `text-embedding-v3`)
  - `DashScope API Key`: Your DashScope API key for authentication
  - `Custom API endpoint URL`: Optional custom endpoint (defaults to `https://dashscope.aliyuncs.com/compatible-mode/v1`)
- **Gemini**: Google's state-of-the-art embedding model with Matryoshka representation learning
- **VoyageAI**: Alternative embedding provider with competitive performance  
- **Ollama**: For local embedding models

#### Code Splitter Configuration
Configure how your code is split into chunks for indexing.

**Splitter Settings:**
- `Splitter Type`: Choose between "AST Splitter" (syntax-aware) or "LangChain Splitter" (character-based)
- `Chunk Size`: Maximum size of each code chunk (default: 1000 characters)
- `Chunk Overlap`: Number of overlapping characters between chunks (default: 200 characters)

> **Recommendation**: Use AST Splitter for better semantic understanding of code structure. Note: The VSCode extension defaults to LangChain Splitter, which can be changed in settings.


#### Hologres Configuration
Code Context uses Hologres as its vector database backend. You need a Hologres instance to store and retrieve code embeddings.

Configure the following Hologres connection parameters:

```bash
HOLOGRES_HOST=your-hologres-host
HOLOGRES_PORT=80
HOLOGRES_DATABASE=your-database-name
HOLOGRES_USER=your-access-key-id
HOLOGRES_PASSWORD=your-access-key-secret
```

### Usage

1. **Set the Configuration**:
   - Open VSCode Settings (Ctrl+, or Cmd+, on Mac)
   - Search for "Semantic Code Search"
   - Set the configuration

2. **Index Codebase**:
   - Open Command Palette (Ctrl+Shift+P or Cmd+Shift+P on Mac)
   - Run "Semantic Code Search: Index Codebase"

3. **Start Searching**:
   - Open Semantic Code Search panel in sidebar
   - Enter search query or right-click on selected code to search

## Commands

- `Semantic Code Search: Semantic Search` - Perform semantic search
- `Semantic Code Search: Index Codebase` - Index current codebase
- `Semantic Code Search: Clear Index` - Clear the index

## Configuration

- `semanticCodeSearch.embeddingProvider.provider` - Embedding provider (OpenAI/VoyageAI/Gemini/Ollama/DashScope)
- `semanticCodeSearch.embeddingProvider.model` - Embedding model to use
- `semanticCodeSearch.embeddingProvider.apiKey` - API key for embedding provider
- `semanticCodeSearch.embeddingProvider.baseURL` - Custom API endpoint URL (optional, for OpenAI, Gemini, and DashScope)
- `semanticCodeSearch.embeddingProvider.outputDimensionality` - Output dimension for Gemini (supports 3072, 1536, 768, 256)
- `semanticCodeSearch.hologres.host` - Hologres server host address
- `semanticCodeSearch.hologres.port` - Hologres server port (default: 80)
- `semanticCodeSearch.hologres.database` - Hologres database name
- `semanticCodeSearch.hologres.user` - Hologres user (Access Key ID)
- `semanticCodeSearch.hologres.password` - Hologres password (Access Key Secret)

## Contributing

This VSCode extension is part of the Code Context monorepo. Please see:
- [Main Contributing Guide](https://github.com/aliyun/code-context-hologres/blob/master/CONTRIBUTING.md) - General contribution guidelines
- [VSCode Extension Contributing](https://github.com/aliyun/code-context-hologres/blob/master/packages/vscode-extension/CONTRIBUTING.md) - Specific development guide for this extension

## Related Packages

- **[code-context-core-hologres](https://github.com/aliyun/code-context-hologres/tree/master/packages/core)** - Core indexing engine used by this extension
- **[code-context-mcp-hologres](https://github.com/aliyun/code-context-hologres/tree/master/packages/mcp)** - Alternative MCP server integration

## Tech Stack

- TypeScript
- VSCode Extension API  
- Hologres Vector Database
- OpenAI/VoyageAI Embeddings

## License

MIT - See [LICENSE](https://github.com/aliyun/code-context-hologres/blob/master/LICENSE) for details
