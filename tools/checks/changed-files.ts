import { execFileSync } from "node:child_process";

/** Lists the files that differ across a range such as `main...HEAD`, or since a single commit. */
export function changedFiles(range: string, cwd = process.cwd()): string[] {
  // With renames, Git would list a moved file only at its new path.
  const args = ["diff", "--name-only", "--no-renames", "-z", range];
  const changed = execFileSync("git", args, { cwd, encoding: "utf8" });
  return changed.split("\0").filter(Boolean);
}
