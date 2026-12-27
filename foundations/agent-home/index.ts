import { realpathSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve, sep } from "node:path";
import { Context, Effect, Schema } from "effect";

type Agent = "codex" | "claude";

const homes = {
  codex: { variable: "CODEX_HOME", directory: ".codex" },
  claude: { variable: "CLAUDE_CONFIG_DIR", directory: ".claude" },
} as const satisfies Record<Agent, { variable: string; directory: string }>;

export const homeVariable = (agent: Agent) => homes[agent].variable;

type Variables = {
  readonly [agent in Agent as (typeof homes)[agent]["variable"]]?: string | undefined;
};

/**
 * The homes a developer chose where a program runs. The terminal's can differ from the server's, so
 * a test that runs both in one process can give one of them its own.
 */
export const HomeVariables = Context.Reference<Variables>("@friction/agent-home/HomeVariables", {
  defaultValue: () => process.env,
});

/** An agent's environment variable names a folder that can't be found. */
export class HomeUnresolved extends Schema.TaggedError<HomeUnresolved>()("HomeUnresolved", {
  variable: Schema.String,
}) {}

/** The home the developer chose with the agent's environment variable, if any. */
export const customHome = Effect.fn(function* (agent: Agent) {
  const variable = homeVariable(agent);
  const home = (yield* HomeVariables)[variable];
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
