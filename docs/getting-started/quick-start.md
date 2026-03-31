# Quick Start Guide

Get Code Context running with AI assistants in under 5 minutes! This guide covers the most common setup using MCP (Model Context Protocol) with Claude Code.

## 🚀 1-Minute Setup for Claude Code

### Step 1: Get API Keys

You'll need:

1. **OpenAI API Key**: Get from [OpenAI Platform](https://platform.openai.com/api-keys)
2. **Hologres Database**: Set up your Hologres connection details

### Step 2: Configure Claude Code

Run this single command to add Code Context to Claude Code:

```bash
claude mcp add code-context-hologres \
  -e OPENAI_API_KEY=sk-your-openai-api-key \
  -e HOLOGRES_HOST=your-hologres-host \
  -e HOLOGRES_PORT=80 \
  -e HOLOGRES_DATABASE=your-database \
  -e HOLOGRES_USER=your-access-id \
  -e HOLOGRES_PASSWORD=your-hologres-password \
  -- npx code-context-mcp-hologres@latest
```

Replace the values with your actual credentials.

### Step 3: Start Using Claude Context

1. **Open Claude Code** in your project directory
2. **Index your codebase**:
   ```
   Index this codebase
   ```
3. **Check indexing status**:
   ```
   Check the indexing status
   ```
4. **Start searching**:
   ```
   Find functions that handle user authentication
   ```

🎉 **That's it!** You now have semantic code search in Claude Code.

## Alternative Quick Setups

<details>
<summary><strong>OpenAI Codex CLI</strong></summary>

```toml
[mcp_servers.code-context-hologres]
command = "npx"
args = ["code-context-mcp-hologres@latest"]
env = { "OPENAI_API_KEY" = "your-openai-api-key", "HOLOGRES_HOST" = "your-hologres-host", "HOLOGRES_PORT" = "80", "HOLOGRES_DATABASE" = "your-database", "HOLOGRES_USER" = "your-access-id", "HOLOGRES_PASSWORD" = "your-hologres-password" }
startup_timeout_ms = 20000
```

</details>

<details>
<summary><strong>Cursor / Windsurf / VS Code / Claude Desktop / Gemini CLI / Qwen Code / Void / Cline / Roo Code</strong></summary>

```json
{
  "mcpServers": {
    "code-context-hologres": {
      "command": "npx",
      "args": ["-y", "code-context-mcp-hologres@latest"],
      "env": {
        "OPENAI_API_KEY": "your-openai-api-key",
        "HOLOGRES_HOST": "your-hologres-host",
        "HOLOGRES_PORT": "80",
        "HOLOGRES_DATABASE": "your-database",
        "HOLOGRES_USER": "your-access-id",
        "HOLOGRES_PASSWORD": "your-hologres-password"
      }
    }
  }
}
```

</details>

<details>
<summary><strong>Other MCP Clients</strong></summary>

The server uses stdio transport and follows the standard MCP protocol. It can be integrated with any MCP-compatible client by running:

```bash
npx code-context-mcp-hologres@latest
```

</details>

> 💡 **Tip**: For easier configuration management, you can use [global environment variables](environment-variables.md) instead of specifying them in each MCP client configuration.
