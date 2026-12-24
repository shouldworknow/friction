# 3. Use the MCP SDK as a client and Effect MCP as a server

**Status:** Accepted, 2026-12-19

## Context

Friction investigates other MCP servers and offers one of its own. As a client, the official TypeScript SDK passed every check. Effect's client missed notifications that tools had changed, and Vercel's left cancelled work running on the server. As a server, Effect MCP absorbed a contract change without adapter edits.

## Decision

Use the official SDK to investigate MCP servers and Effect MCP to expose Friction's operations.

## Consequences

- Friction's MCP server shares its contracts with the rest of the application.
- Effect MCP's server API was unstable in 4.2.1. It needs `allowSessionTermination`, and each session must be bound to its authenticated owner. Retest both, and permission changes, on every upgrade.
- The SDK can report invalid server output with the same error code a tool uses for invalid arguments. Telling them apart means capturing the response before the SDK validates it.
- Closing a connection doesn't always stop work on the server.
