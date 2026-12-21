import "@modelcontextprotocol/sdk/shared/transport.js";

// MCP SDK 1.32.3 expects the DOM's HeadersInit. Use Node's fetch types only
// in the transport module so the tools keep their Node-only environment.
declare module "@modelcontextprotocol/sdk/shared/transport.js" {
  type HeadersInit = NonNullable<RequestInit["headers"]>;
}
