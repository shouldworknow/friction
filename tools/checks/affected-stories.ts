import { execFileSync } from "node:child_process";
import { changedFiles } from "./changed-files.ts";

/**
 * Says whether a change could affect the design system's stories, so CI and
 * `vp run verify` can leave them out if it can't. The merge queue always runs them.
 */

const storyDirectories = ["foundations/design-system/", "tools/reference-browser/", ".github/"];

function couldAffectStories(file: string): boolean {
  // Files at the root choose dependencies, the toolchain and shared configuration.
  if (!file.includes("/")) return !file.endsWith(".md") && file !== "LICENSE";
  return storyDirectories.some((directory) => file.startsWith(directory));
}

export function affectsStories(base: string, cwd = process.cwd()): boolean {
  const args = ["ls-files", "--others", "--exclude-standard", "-z"];
  const untracked = execFileSync("git", args, { cwd, encoding: "utf8" }).split("\0");
  return [...changedFiles(base, cwd), ...untracked.filter(Boolean)].some(couldAffectStories);
}

if (import.meta.main) {
  const [base] = process.argv.slice(2);
  if (base === undefined) throw new Error("Name the commit to compare with.");
  console.log(`stories=${affectsStories(base)}`);
}
