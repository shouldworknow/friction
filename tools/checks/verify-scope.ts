import { spawnSync } from "node:child_process";
import { affectsStories } from "./affected-stories.ts";

/** Names the script that runs what CI would run for this checkout's change. */
export function verifyScript(cwd = process.cwd()): string {
  const git = spawnSync("git", ["merge-base", "origin/main", "HEAD"], { cwd, encoding: "utf8" });
  if (git.status !== 0) return "verify:all";
  return affectsStories(git.stdout.trim(), cwd) ? "verify:all" : "verify:without-stories";
}

if (import.meta.main) console.log(verifyScript());
