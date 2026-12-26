import { realpathSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve, sep } from "node:path";

type Agent = "codex" | "claude";

const homes: Record<Agent, { variable: string; directory: string }> = {
  codex: { variable: "CODEX_HOME", directory: ".codex" },
  claude: { variable: "CLAUDE_CONFIG_DIR", directory: ".claude" },
};

export const homeVariable = (agent: Agent) => homes[agent].variable;

/** The home the developer chose with the agent's environment variable, if any. */
export function customHome(agent: Agent) {
  const home = process.env[homeVariable(agent)];
  if (!home) return undefined;
  return agent === "codex" ? resolveLinks(home) : resolve(home);
}

/** Where a coding agent keeps its sessions and settings. */
export function agentHome(agent: Agent) {
  return customHome(agent) ?? join(homedir(), homes[agent].directory);
}

// Resolve symlinks before ".." as Codex does, even if the final directory is new.
function resolveLinks(home: string) {
  const parts = home.split(sep);
  const parent = parts.lastIndexOf("..");
  if (parent < 0) return resolve(home);
  const existing = realpathSync.native(parts.slice(0, parent + 1).join(sep));
  return join(existing, ...parts.slice(parent + 1));
}
