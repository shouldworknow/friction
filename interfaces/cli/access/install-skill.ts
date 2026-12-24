import { hash } from "node:crypto";
import {
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { join, resolve, sep } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { Effect } from "effect";

const name = "friction-investigate";
const manifest = ".friction-install.json";
const files = ["SKILL.md", "agents/openai.yaml"];

class InstallError extends Error {}

function stat(path: string) {
  return lstatSync(path, { throwIfNoEntry: false });
}

// Only the bundled files can be installed. Never take paths from a local manifest.
function fingerprint(directory: string) {
  const checksums = Object.fromEntries(
    files.map((file) => [file, hash("sha256", readFileSync(join(directory, file)))]),
  );
  return JSON.stringify({ format: 1, skill: name, files: checksums }) + "\n";
}

function stageBundle(bundle: string, next: string) {
  mkdirSync(next);
  mkdirSync(join(next, "agents"));
  for (const file of files) writeFileSync(join(next, file), readFileSync(join(bundle, file)));
  const expected = fingerprint(next);
  writeFileSync(join(next, manifest), expected);
  return expected;
}

function regular(path: string) {
  const info = stat(path);
  return info?.isFile() && info.nlink === 1;
}

function hasLayout(directory: string, managed: boolean) {
  const agents = join(directory, "agents");
  if (!stat(agents)?.isDirectory()) return false;
  // Extra files (including hidden ones) and links can be local customizations.
  const entries = ["SKILL.md", "agents"];
  if (managed) entries.push(manifest);
  return (
    isDeepStrictEqual(readdirSync(directory).toSorted(), entries.toSorted()) &&
    isDeepStrictEqual(readdirSync(agents), ["openai.yaml"]) &&
    files.every((file) => regular(join(directory, file)))
  );
}

function checkInstallation(directory: string, expected: string) {
  if (!stat(directory)?.isDirectory()) return "conflict";
  const path = join(directory, manifest);
  const managed = !!stat(path);
  if (!hasLayout(directory, managed)) return "conflict";
  const actual = fingerprint(directory);
  if (!managed) return actual === expected ? "current" : "conflict";
  if (!regular(path) || readFileSync(path, "utf8") !== actual) return "conflict";
  return actual === expected ? "current" : "update";
}

function publish(bundle: string, target: string, next: string, previous: string) {
  const expected = stageBundle(bundle, next);
  if (!stat(target)) {
    renameSync(next, target);
    return "Installed the Investigation skill at " + target;
  }
  const status = checkInstallation(target, expected);
  if (status === "current") return "The Investigation skill is up to date at " + target;
  if (status === "conflict")
    throw new InstallError(
      "Kept the modified or unfamiliar installation at " +
        target +
        ". Review it and move it outside the skills directory before retrying.",
    );
  renameSync(target, previous);
  try {
    // Recheck the directory we actually moved before discarding it.
    if (checkInstallation(previous, expected) !== "update")
      throw new InstallError("The installed skill changed during setup. Review it and retry.");
    renameSync(next, target);
  } catch (error) {
    if (!stat(target)) renameSync(previous, target);
    throw error;
  }
  return "Updated the Investigation skill at " + target;
}

function install(bundle: string, root: string) {
  const target = join(root, name);
  const work = join(root, "." + name + ".install");
  const next = join(work, "next");
  const previous = join(work, "previous");
  if (stat(root)?.isSymbolicLink())
    throw new InstallError(
      "Cannot install through a symbolic link at " +
        root +
        ". Choose a Codex home with a regular skills directory.",
    );
  mkdirSync(root, { recursive: true, mode: 0o700 });
  if (stat(work))
    throw new InstallError(
      "Another installation may be in progress. If it has stopped, review and move " +
        work +
        " outside the skills directory before retrying.",
    );
  mkdirSync(work, { mode: 0o700 });
  let result;
  try {
    result = publish(bundle, target, next, previous);
  } catch (error) {
    // Never clean up the only remaining copy if restoration failed.
    if (stat(previous))
      throw new InstallError(
        "Could not restore the Investigation skill at " +
          target +
          ". Recover your previous installation from " +
          previous +
          " before retrying.",
      );
    rmSync(work, { recursive: true });
    throw error;
  }
  try {
    rmSync(work, { recursive: true });
  } catch {
    return (
      result +
      ". Cleanup failed. Review and move " +
      work +
      " outside the skills directory before the next update"
    );
  }
  return result;
}

export function codexHome() {
  const home = process.env["CODEX_HOME"];
  if (!home) return undefined;
  // Resolve symlinks before ".." as Codex does, even if the final directory is new.
  const parts = home.split(sep);
  const parent = parts.lastIndexOf("..");
  if (parent < 0) return resolve(home);
  const existing = realpathSync.native(parts.slice(0, parent + 1).join(sep));
  return join(existing, ...parts.slice(parent + 1));
}

export function installSkill(bundle: string, home = codexHome()) {
  const root = join(home ?? join(homedir(), ".codex"), "skills");
  return Effect.try({
    try: () => install(bundle, root) + ". Restart Codex to use $friction-investigate.",
    catch: (error) =>
      error instanceof InstallError
        ? error.message
        : "Could not install the Investigation skill at " +
          join(root, name) +
          ". Check the directory and permissions.",
  });
}
