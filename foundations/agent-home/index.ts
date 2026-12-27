import { realpathSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve, sep } from "node:path";
import { Context, Effect, Schema } from "effect";

type Agent = "codex" | "claude";

const homes: Record<Agent, { variable: string; directory: string }> = {
  codex: { variable: "CODEX_HOME", directory: ".codex" },
  claude: { variable: "CLAUDE_CONFIG_DIR", directory: ".claude" },
};

export const homeVariable = (agent: Agent) => homes[agent].variable;

/**
 * The variables a developer set where a program runs. The terminal's can differ from the server's,
 * so a test that runs both in one process can give one of them its own.
 */
export const Environment = Context.Reference<Readonly<Record<string, string | undefined>>>(
  "@friction/agent-home/Environment",
  { defaultValue: () => process.env },
);

/** An agent's environment variable names a folder that can't be found. */
export class HomeUnresolved extends Schema.TaggedError<HomeUnresolved>()("HomeUnresolved", {
  variable: Schema.String,
}) {}

/** The home the developer chose with the agent's environment variable, if any. */
export const customHome = Effect.fn(function* (agent: Agent) {
  const variable = homeVariable(agent);
  const home = (yield* Environment)[variable];
  if (!home) return undefined;
  return yield* Effect.try({
    try: () => (agent === "codex" ? resolveLinks(home) : resolve(home)),
    catch: () => new HomeUnresolved({ variable }),
  });
});

/** Where a coding agent keeps its sessions and settings. */
export const agentHome = Effect.fn(function* (agent: Agent) {
  return (yield* customHome(agent)) ?? join(homedir(), homes[agent].directory);
});

// Resolve symlinks before ".." as Codex does, even if the final directory is new.
function resolveLinks(home: string) {
  const parts = home.split(sep);
  const parent = parts.lastIndexOf("..");
  if (parent < 0) return resolve(home);
  const existing = realpathSync.native(parts.slice(0, parent + 1).join(sep));
  return join(existing, ...parts.slice(parent + 1));
}
