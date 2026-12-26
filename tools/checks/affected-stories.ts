import { execFileSync } from "node:child_process";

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
  const list = (...args: string[]) =>
    execFileSync("git", args, { cwd, encoding: "utf8" }).split("\0").filter(Boolean);

  // With renames, Git would list a file moved out of the design system only at its new path.
  const changed = list("diff", "--name-only", "--no-renames", "-z", base);
  const untracked = list("ls-files", "--others", "--exclude-standard", "-z");
  return [...changed, ...untracked].some(couldAffectStories);
}

if (import.meta.main) {
  const [base] = process.argv.slice(2);
  if (base === undefined) throw new Error("Name the commit to compare with.");
  console.log(`stories=${affectsStories(base)}`);
}
