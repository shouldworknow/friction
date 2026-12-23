import { spawnSync } from "node:child_process";
import { hash } from "node:crypto";
import { realpathSync, statSync } from "node:fs";
import { basename, dirname } from "node:path";

// A project association is a local default, never a grant of access.
export function identifyProject(cwd: string) {
  const result = spawnSync("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], {
    cwd,
    encoding: "utf8",
    env: { PATH: process.env["PATH"], HOME: process.env["HOME"], LC_ALL: "C" },
  });
  // Git can report warnings before the diagnostic or stop at a filesystem boundary.
  // A broken .git file produces a different error. Never quietly bind it to cwd.
  const git = result.status === 0;
  const outsideRepository =
    result.status === 128 &&
    /^fatal: not a git repository \(or any (?:of the parent directories\)|parent up to mount point )/m.test(
      result.stderr,
    );
  if (!git && !outsideRepository) throw new Error("Cannot identify the current project.");
  const path = realpathSync(git ? result.stdout.replace(/\n$/, "") : cwd);
  // A new clone in a deleted checkout's location must not inherit its association.
  const stat = statSync(path, { bigint: true });
  const identity = JSON.stringify([
    git ? "git" : "directory",
    path,
    String(stat.ino),
    String(stat.birthtimeNs),
  ]);
  const name = basename(git && basename(path) === ".git" ? dirname(path) : path);
  // Keep paths out of the catalog and bound the size of the indexed key.
  return { projectKey: hash("sha256", identity), name };
}
