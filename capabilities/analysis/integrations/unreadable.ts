import { existsSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import type { SessionControl } from "./analyst-process.ts";

// The repository holds reviewer expectations and saved reviews, which a model under test must not read.
const repository = join(import.meta.dirname, "../../..");

// A sandbox can match a path as written or as resolved, so a link gets both.
const resolved = (path: string) => (existsSync(path) ? [path, realpathSync(path)] : [path]);

/**
 * What no analyst session may read: this repository, where either coding agent keeps its
 * unmasked sessions and sign-ins, and what the caller hides. The rest of the machine stays
 * readable, because the session needs its own tools.
 */
export function unreadable({ signIn, hidden = [] }: SessionControl) {
  const { CODEX_HOME, CLAUDE_CONFIG_DIR } = process.env;
  const home = homedir();
  const chosen = [CODEX_HOME, CLAUDE_CONFIG_DIR, signIn?.home].filter((path) => path !== undefined);
  const defaults = [".codex", ".claude", ".claude.json"].map((name) => join(home, name));
  const paths = [repository, ...defaults, ...chosen, ...hidden].flatMap((path) =>
    resolved(resolve(path)),
  );
  return [...new Set(paths)];
}
