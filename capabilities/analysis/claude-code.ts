import { join } from "node:path";

// The repository holds reviewer expectations and saved reviews, which a model under test must not read.
const repository = join(import.meta.dirname, "../..");

// A fresh session that ignores the developer's settings, skills and other MCP servers.
export const isolatedSession = [
  "--print",
  "--restricted",
  "--strict-mcp-config",
  "--no-session-persistence",
  "--disable-slash-commands",
  "--permission-prompts",
  "none",
  "--output-format",
  "stream-json",
  "--verbose",
];

// Every command may run because the sandbox confines it. Without one, Claude Code refuses to start.
export function sandboxedShell(directory: string) {
  const sandbox = {
    enabled: true,
    failIfUnavailable: true,
    allowUnsandboxedCommands: false,
    filesystem: { denyRead: [repository], denyWrite: [directory] },
  };
  return ["--settings", JSON.stringify({ sandbox }), "--allowed-tools", "Bash"];
}
