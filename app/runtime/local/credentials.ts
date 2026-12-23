import { hkdfSync, randomBytes, timingSafeEqual } from "node:crypto";
import {
  closeSync,
  constants,
  fstatSync,
  lstatSync,
  openSync,
  readFileSync,
  mkdirSync,
  rmSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { Effect } from "effect";

function checkDirectory(path: string) {
  const info = lstatSync(path);
  if (!info.isDirectory() || info.uid !== process.getuid?.() || (info.mode & 0o077) !== 0)
    throw new Error("Expected a private Friction directory.");
}

function privateValue(file: string) {
  const fd = openSync(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const info = fstatSync(fd);
    if (
      !info.isFile() ||
      info.uid !== process.getuid?.() ||
      (info.mode & 0o077) !== 0 ||
      info.size > 128
    )
      throw new Error("Expected a private Friction file.");
    return readFileSync(fd, "utf8");
  } finally {
    closeSync(fd);
  }
}

class InvalidCredential extends Error {}
class EnvironmentMismatch extends Error {}

function key(root: string, dev: boolean) {
  checkDirectory(root);
  const [mode, secret, extra] = privateValue(join(root, "developer.token")).split(":");
  if (
    (mode !== "installed" && mode !== "development") ||
    extra !== undefined ||
    !secret ||
    !/^[a-f0-9]{64}$/.test(secret)
  )
    throw new InvalidCredential();
  if (mode !== (dev ? "development" : "installed")) throw new EnvironmentMismatch();
  return Buffer.from(secret, "hex");
}

// Only a per-launch bearer travels over HTTP. Even a stale listener after a crash
// cannot collect a credential that works on the next launch.
function bearer(secret: Buffer, salt: string) {
  return (
    "Bearer " +
    Buffer.from(hkdfSync("sha256", secret, salt, "friction/developer", 32)).toString("hex")
  );
}

export function developerAuthorization(database: string, port: number, dev: boolean) {
  const root = dirname(database);
  const secret = key(root, dev);
  const [address, salt] = privateValue(join(root, "runtime")).split(":");
  if (address !== String(port) || !salt || !/^[a-f0-9]{64}$/.test(salt))
    throw new Error("No matching runtime.");
  return bearer(secret, salt);
}

const privateDirectory =
  "Friction needs a private data directory and a private developer.token file owned by the current user.";

export function prepareDirectory(database: string, dev: boolean) {
  return Effect.try({
    try: () => {
      const root = dirname(database);
      mkdirSync(root, { recursive: true, mode: 0o700 });
      checkDirectory(root);
      const exists = lstatSync(join(root, "developer.token"), { throwIfNoEntry: false });
      const secret = exists ? key(root, dev) : undefined;
      mkdirSync(database, { recursive: true, mode: 0o700 });
      checkDirectory(database);
      return secret;
    },
    catch: (error) =>
      error instanceof EnvironmentMismatch
        ? "The developer credential belongs to a different environment. Check the data directory."
        : error instanceof InvalidCredential
          ? "The developer credential is malformed. Check developer.token in the private data directory."
          : privateDirectory,
  });
}

export function createDeveloperCredential(database: string, dev: boolean) {
  return Effect.try({
    try: () => {
      const mode = dev ? "development" : "installed";
      const secret = randomBytes(32);
      writeFileSync(
        join(dirname(database), "developer.token"),
        mode + ":" + secret.toString("hex"),
        {
          flag: "wx",
          mode: 0o600,
        },
      );
      return secret;
    },
    catch: () => privateDirectory,
  });
}

export function serverCredentials(database: string, secret: Buffer) {
  const root = dirname(database);
  const salt = randomBytes(32).toString("hex");
  const expected = Buffer.from(bearer(secret, salt));
  return {
    verifyDeveloper(header: string | undefined) {
      const actual = Buffer.from(header ?? "");
      return actual.length === expected.length && timingSafeEqual(actual, expected);
    },
    publish(port: number) {
      const path = join(root, "runtime");
      const tmp = path + "." + salt;
      writeFileSync(tmp, port + ":" + salt, { flag: "wx", mode: 0o600 });
      try {
        renameSync(tmp, path);
      } finally {
        rmSync(tmp, { force: true });
      }
      return () => rmSync(path, { force: true });
    },
  };
}
