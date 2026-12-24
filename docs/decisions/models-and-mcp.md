# Effect AI for models, two MCP libraries

**In use.** Friction owns the agent loop and calls models through Effect AI. It uses the official MCP TypeScript SDK to investigate other MCP servers, and Effect MCP to serve its own.

## Why

- **Models.** Effect AI and Vercel AI SDK both passed 25 simulated OpenAI and Anthropic cases. Vercel needed less adapter code. Effect gave the same typed failures for every provider. Live checks covered only successful Anthropic calls.
- **MCP client.** The official SDK preserved tool changes and cancellation over stdio and Streamable HTTP.
- **MCP server.** Effect MCP reused application schemas and absorbed a contract change without adapter edits.

## Consequences

- Validate proposed Actions before running them. Test truncated streams, token limits and unexpected retries.
- Adapters sent different schema strictness and caching settings for the same tool. Keep the actual request linked to its response and to what the Actor saw.
- The SDK reports the same error code for invalid server output as a tool can for invalid arguments. To tell them apart, capture the response before the SDK validates it.
- Closing an MCP connection doesn't always stop work on the server.
- Effect 4.2.1's MCP server needs `allowSessionTermination`, and each session must be bound to its authenticated owner. Its API is unstable, so retest both and permission changes on every upgrade.

## Exception

The analyst runs in Codex CLI. This is a prototype shortcut limited to [`@friction/analysis`](../../capabilities/analysis/analyze.ts).
