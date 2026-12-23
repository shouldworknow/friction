import { hash, hkdfSync, randomBytes, timingSafeEqual } from "node:crypto";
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
import { mcpAuthorization } from "@friction/access/core";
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

function credentialProblem(error: unknown) {
  if (error instanceof EnvironmentMismatch)
    return "The developer credential belongs to a different environment. Check the data directory.";
  if (error instanceof InvalidCredential)
    return "The developer credential is malformed. Check developer.token in the private data directory.";
  return privateDirectory;
}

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
    catch: credentialProblem,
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
    ...grantCredentials(root),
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

const digest = (token: string) => hash("sha256", token);
const credentialPath = (root: string, id: string) => join(root, "grant-" + id + ".token");

function load(root: string, id: string) {
  try {
    const token = privateValue(credentialPath(root, id));
    if (/^[a-f0-9]{64}$/.test(token)) return { state: "ready", token } as const;
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT")
      return { state: "missing" } as const;
  }
  return { state: "invalid" } as const;
}

// Only the developer API can issue credentials. Each runtime exposes a different
// bearer for the same grant, never the secret that persists across restarts.
function grantCredentials(root: string) {
  const salt = randomBytes(32);
  function header(id: string, token: string) {
    const bytes = hkdfSync("sha256", Buffer.from(token, "hex"), salt, "friction/mcp", 32);
    return "Bearer " + id + "." + Buffer.from(bytes).toString("hex");
  }

  function inspect(id: string) {
    const value = load(root, id);
    if (value.state !== "ready") return value;
    return {
      state: "ready",
      digest: digest(value.token),
      bearer: header(id, value.token),
    } as const;
  }
  return {
    inspect,
    verify(authorization: string | undefined) {
      const id = mcpAuthorization.exec(authorization ?? "")?.[1];
      if (!id) return undefined;
      const value = inspect(id);
      if (
        value.state !== "ready" ||
        !timingSafeEqual(Buffer.from(value.bearer), Buffer.from(authorization ?? ""))
      )
        return undefined;
      return { id, digest: value.digest };
    },
    issue() {
      const token = randomBytes(32).toString("hex");
      return {
        digest: digest(token),
        save: (id: string) =>
          Effect.try({
            try: () => writeFileSync(credentialPath(root, id), token, { flag: "wx", mode: 0o600 }),
            catch: () => "Could not store a private credential. Check the Friction data directory.",
          }),
      };
    },
    remove: (id: string) =>
      Effect.try({
        try: () => rmSync(credentialPath(root, id), { force: true }),
        catch: () => "Access revoked. Could not remove the obsolete credential file.",
      }),
  };
}
