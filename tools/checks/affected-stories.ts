import { execFileSync } from "node:child_process";

/**
 * Says whether a change could affect the design system's stories, so CI can
 * leave them out of a pull request that can't. The merge queue always runs them.
 */

const storyDirectories = ["foundations/design-system/", "tools/reference-browser/", ".github/"];

function couldAffectStories(file: string): boolean {
  // Files at the root choose dependencies, the toolchain and shared configuration.
  if (!file.includes("/")) return !file.endsWith(".md") && file !== "LICENSE";
  return storyDirectories.some((directory) => file.startsWith(directory));
}

export function affectsStories(base: string, cwd = process.cwd()): boolean {
  // With renames, Git would list a file moved out of the design system only at its new path.
  const args = ["diff", "--name-only", "--no-renames", "-z", base, "HEAD"];
  const changed = execFileSync("git", args, { cwd, encoding: "utf8" });
  return changed.split("\0").filter(Boolean).some(couldAffectStories);
}

if (import.meta.main) {
  const [base] = process.argv.slice(2);
  if (base === undefined) throw new Error("Name the commit to compare with.");
  console.log(`stories=${affectsStories(base)}`);
}
