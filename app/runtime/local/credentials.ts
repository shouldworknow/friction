import { hkdfSync, randomBytes, timingSafeEqual } from "node:crypto";
import {
  closeSync,
  constants,
  fstatSync,
  lstatSync,
  openSync,
  readFileSync,
  readdirSync,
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

function publications(root: string) {
  return readdirSync(root).filter((file) => /^runtime\.[a-f0-9]{64}$/.test(file));
}

export function developerAuthorization(database: string, port: number, dev: boolean) {
  const root = dirname(database);
  const secret = key(root, dev);
  const [file, extra] = publications(root);
  if (!file || extra || privateValue(join(root, file)) !== String(port))
    throw new Error("No matching runtime.");
  return bearer(secret, file.slice("runtime.".length));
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
      if (lstatSync(database, { throwIfNoEntry: false })) checkDirectory(database);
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
      // Only the cluster owner publishes. Retire stale launches, but let each
      // finalizer remove only its own file, even when the port is reused.
      const path = join(root, "runtime." + salt);
      const tmp = path + ".tmp";
      writeFileSync(tmp, String(port), { flag: "wx", mode: 0o600 });
      try {
        for (const previous of publications(root)) rmSync(join(root, previous), { force: true });
        renameSync(tmp, path);
      } finally {
        rmSync(tmp, { force: true });
      }
      return () => rmSync(path, { force: true });
    },
  };
}
