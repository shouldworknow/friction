import { existsSync, readdirSync, realpathSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import type { SessionControl } from "./analyst-process.ts";

// The repository holds reviewer expectations and saved reviews, which a model under test must not read.
const repository = join(import.meta.dirname, "../../..");

// A sandbox can match a path as written or as resolved, so a link gets both.
const resolved = (path: string) => (existsSync(path) ? [path, realpathSync(path)] : [path]);

// Codex CLI's installer puts the program here, and Codex can't start its sandbox without reading it.
const program = "packages";

// Hiding a parent can't be undone for a child, so a Codex home is hidden entry by entry.
function withoutProgram(home: string) {
  if (!existsSync(home) || !statSync(home).isDirectory()) return [home];
  return readdirSync(home)
    .filter((name) => name !== program)
    .map((name) => join(home, name));
}

const named = (paths: readonly (string | undefined)[]) =>
  paths.filter((path) => path !== undefined).flatMap((path) => resolved(resolve(path)));

/**
 * What no analyst session may read: this repository, where either coding agent keeps its
 * unmasked sessions and sign-ins, and what the caller hides. The rest of the machine stays
 * readable, because the session needs its own tools.
 */
export function unreadable({ signIn, hidden = [] }: SessionControl, agent: "codex" | "claude") {
  const { CODEX_HOME, CLAUDE_CONFIG_DIR } = process.env;
  const home = homedir();
  const codexHomes = [
    join(home, ".codex"),
    CODEX_HOME,
    agent === "codex" ? signIn?.home : undefined,
  ];
  const claudeHomes = [
    join(home, ".claude"),
    join(home, ".claude.json"),
    CLAUDE_CONFIG_DIR,
    agent === "claude" ? signIn?.home : undefined,
  ];
  const paths = [
    ...named([repository, ...claudeHomes, ...hidden]),
    ...named(codexHomes).flatMap(withoutProgram),
  ];
  return [...new Set(paths)];
}
