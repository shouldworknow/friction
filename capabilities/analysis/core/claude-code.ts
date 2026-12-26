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

type Confinement = { readonly unreadable: readonly string[]; readonly unwritable: string };

// Every command may run because the sandbox confines it. Without one, Claude Code refuses to start.
export function sandboxedShell({ unreadable, unwritable }: Confinement) {
  const sandbox = {
    enabled: true,
    failIfUnavailable: true,
    allowUnsandboxedCommands: false,
    filesystem: { denyRead: unreadable, denyWrite: [unwritable] },
  };
  return ["--settings", JSON.stringify({ sandbox }), "--allowed-tools", "Bash"];
}
