import { realpathSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve, sep } from "node:path";
import { SourceType } from "@friction/sources/core";
import { choose, required } from "./usage.ts";

const homes: Record<SourceType, { variable: string; directory: string }> = {
  codex: { variable: "CODEX_HOME", directory: ".codex" },
  claude: { variable: "CLAUDE_CONFIG_DIR", directory: ".claude" },
};

/** The coding agent named after a command such as `import` or `setup`. */
export function chooseAgent(command: string, given: string | undefined) {
  return choose("agent", required(command, given, "codex or claude"), SourceType.literals);
}

export const homeVariable = (agent: SourceType) => homes[agent].variable;

/** The home the developer chose with the agent's environment variable, if any. */
export function customHome(agent: SourceType) {
  const home = process.env[homeVariable(agent)];
  if (!home) return undefined;
  return agent === "codex" ? resolveLinks(home) : resolve(home);
}

export function agentHome(agent: SourceType) {
  return customHome(agent) ?? join(homedir(), homes[agent].directory);
}

export function unresolvedHome(agent: SourceType) {
  return `Cannot resolve ${homeVariable(agent)}. Check the directory and permissions.`;
}

// Resolve symlinks before ".." as Codex does, even if the final directory is new.
function resolveLinks(home: string) {
  const parts = home.split(sep);
  const parent = parts.lastIndexOf("..");
  if (parent < 0) return resolve(home);
  const existing = realpathSync.native(parts.slice(0, parent + 1).join(sep));
  return join(existing, ...parts.slice(parent + 1));
}
