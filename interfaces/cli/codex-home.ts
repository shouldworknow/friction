import { realpathSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve, sep } from "node:path";

/** The Codex home chosen with CODEX_HOME, if any. */
export function customCodexHome() {
  const home = process.env["CODEX_HOME"];
  if (!home) return undefined;
  // Resolve symlinks before ".." as Codex does, even if the final directory is new.
  const parts = home.split(sep);
  const parent = parts.lastIndexOf("..");
  if (parent < 0) return resolve(home);
  const existing = realpathSync.native(parts.slice(0, parent + 1).join(sep));
  return join(existing, ...parts.slice(parent + 1));
}

export function codexHome() {
  return customCodexHome() ?? join(homedir(), ".codex");
}

export const unresolvedCodexHome =
  "Cannot resolve CODEX_HOME. Check the directory and permissions.";
