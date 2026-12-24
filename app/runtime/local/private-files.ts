import {
  closeSync,
  constants,
  fstatSync,
  lstatSync,
  openSync,
  readFileSync,
  writeFileSync,
  type Stats,
} from "node:fs";

const maxBytes = 128;

function onlyOwnerCanAccess({ uid, mode }: Stats) {
  return uid === process.getuid?.() && (mode & 0o077) === 0;
}

export function requirePrivateDirectory(path: string) {
  const info = lstatSync(path);
  if (!info.isDirectory() || !onlyOwnerCanAccess(info))
    throw new Error("Expected a private Friction directory.");
}

export function readPrivateFile(path: string) {
  // Check the open file, so that it can't be replaced between the check and the read.
  const file = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const info = fstatSync(file);
    if (!info.isFile() || !onlyOwnerCanAccess(info) || info.size > maxBytes)
      throw new Error("Expected a private Friction file.");
    return readFileSync(file, "utf8");
  } finally {
    closeSync(file);
  }
}

export function createPrivateFile(path: string, contents: string) {
  writeFileSync(path, contents, { flag: "wx", mode: 0o600 });
}

// Unlike existsSync, this also finds a symlink whose target is missing.
export function entryExists(path: string) {
  return lstatSync(path, { throwIfNoEntry: false }) !== undefined;
}
