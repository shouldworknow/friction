import { execFileSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempDisposableSync,
  readdirSync,
  renameSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect } from "effect";
import { expect, test, vi } from "vite-plus/test";
import {
  createDeveloperCredential,
  developerAuthorization,
  prepareDirectory,
  serverCredentials,
} from "../runtime/local/credentials.ts";

const secret = Buffer.alloc(32, 1);
const token = `installed:${secret.toString("hex")}`;
const grantId = "9a7ce24f-6bbc-4a05-aa32-8c8de83aa277";
const port = 4783;

function credentialDirectory() {
  const data = mkdtempDisposableSync(join(tmpdir(), "friction-credentials-"));
  const root = join(data.path, "data");
  mkdirSync(root, { mode: 0o700 });
  const database = join(root, "postgres");
  const tokenFile = join(root, "developer.token");
  writeFileSync(tokenFile, token, { mode: 0o600 });
  return {
    root,
    database,
    tokenFile,
    outside: join(data.path, "outside"),
    launch: () => serverCredentials(database, secret),
    authorization: () => developerAuthorization(database, port, false),
    prepare: () => Effect.runPromise(prepareDirectory(database, false)),
    prepareError: () => Effect.runPromise(Effect.flip(prepareDirectory(database, false))),
    publishedFiles: () => readdirSync(root).filter((file) => file.startsWith("runtime")),
    [Symbol.dispose]: () => data.remove(),
  };
}

async function savedGrant(data: ReturnType<typeof credentialDirectory>) {
  const credentials = data.launch();
  await Effect.runPromise(credentials.issue().save(grantId));
  return { credentials, file: join(data.root, `grant-${grantId}.token`) };
}

function bearerOf(credential: ReturnType<ReturnType<typeof serverCredentials>["inspect"]>) {
  if (credential.state !== "ready") throw new Error(`The credential is ${credential.state}.`);
  return credential.bearer;
}

const exposedFileModes = ["640", "620", "610", "604", "602", "601"];
const exposedDirectoryModes = ["740", "720", "710", "704", "702", "701"];

test("a private token is accepted", async () => {
  using data = credentialDirectory();

  expect(await data.prepare()).toEqual(secret);
});

test.each(exposedFileModes)("a token with mode %s is refused", async (mode) => {
  using data = credentialDirectory();
  chmodSync(data.tokenFile, mode);

  expect(await data.prepareError()).toContain("private developer.token file");
});

test.each(exposedDirectoryModes)("a data directory with mode %s is refused", async (mode) => {
  using data = credentialDirectory();
  chmodSync(data.root, mode);

  expect(await data.prepareError()).toContain("private data directory");
});

test("a command refuses to read the token from an exposed data directory", () => {
  using data = credentialDirectory();
  data.launch().publish(port);
  chmodSync(data.root, 0o755);

  expect(() => data.authorization()).toThrow("private Friction directory");
});

test("an exposed database directory is refused", async () => {
  using data = credentialDirectory();
  mkdirSync(data.database, { mode: 0o700 });
  chmodSync(data.database, 0o750);

  expect(await data.prepareError()).toContain("private data directory");
});

test("a data directory owned by another user is refused", async () => {
  using data = credentialDirectory();
  using user = vi.spyOn(process, "getuid").mockReturnValue(statSync(data.root).uid + 1);

  expect(await data.prepareError()).toContain("owned by the current user");
  expect(user).toHaveBeenCalled();
});

test("a symlink to a private token is refused", async () => {
  using data = credentialDirectory();
  renameSync(data.tokenFile, data.outside);
  symlinkSync(data.outside, data.tokenFile);

  expect(await data.prepareError()).toContain("private developer.token file");
});

test("a symlink to a private data directory is refused", async () => {
  using data = credentialDirectory();
  renameSync(data.root, data.outside);
  symlinkSync(data.outside, data.root);

  expect(await data.prepareError()).toContain("private data directory");
});

test("a named pipe in place of the token is refused without waiting for a writer", async () => {
  using data = credentialDirectory();
  renameSync(data.tokenFile, data.outside);
  execFileSync("mkfifo", ["-m", "600", data.tokenFile]);

  expect(await data.prepareError()).toContain("private developer.token file");
});

test.each([
  { problem: "empty", text: "" },
  { problem: "missing its secret", text: "installed:" },
  { problem: "too short", text: token.slice(0, -1) },
  { problem: "too long", text: `${token}a` },
  { problem: "followed by another part", text: `${token}:extra` },
  { problem: "followed by a line break", text: `${token}\n` },
  { problem: "from an unknown environment", text: token.replace("installed", "other") },
])("a token that is $problem is malformed", async ({ text }) => {
  using data = credentialDirectory();
  writeFileSync(data.tokenFile, text);

  expect(await data.prepareError()).toContain("malformed");
});

test("an oversized token is refused without being read", async () => {
  using data = credentialDirectory();
  writeFileSync(data.tokenFile, "a".repeat(129));

  expect(await data.prepareError()).toContain("private developer.token file");
});

test("a new token is readable only by its owner", async () => {
  using data = credentialDirectory();
  renameSync(data.tokenFile, data.outside);

  await Effect.runPromise(createDeveloperCredential(data.database, false));

  expect(statSync(data.tokenFile).mode & 0o777).toBe(0o600);
});

test("creating a token never replaces an existing one", async () => {
  using data = credentialDirectory();

  await Effect.runPromise(Effect.flip(createDeveloperCredential(data.database, false)));

  expect(await data.prepare()).toEqual(secret);
});

test("a command authenticates with the running server", () => {
  using data = credentialDirectory();
  const server = data.launch();
  server.publish(port);

  expect(server.verifyDeveloper(data.authorization())).toBe(true);
});

test.each([undefined, "", "Bearer ", `Bearer ${secret.toString("hex")}`])(
  "the server rejects the developer header %j",
  (header) => {
    using data = credentialDirectory();

    expect(data.launch().verifyDeveloper(header)).toBe(false);
  },
);

test("a developer header stops working at the next launch", () => {
  using data = credentialDirectory();
  data.launch().publish(port);
  const previous = data.authorization();

  expect(data.launch().verifyDeveloper(previous)).toBe(false);
});

test("a command refuses a server published on another port", () => {
  using data = credentialDirectory();
  data.launch().publish(port + 1);

  expect(() => data.authorization()).toThrow("No matching runtime");
});

test("a command refuses to choose between two published servers", () => {
  using data = credentialDirectory();
  data.launch().publish(port);
  writeFileSync(join(data.root, `runtime.${"a".repeat(64)}`), String(port), { mode: 0o600 });

  expect(() => data.authorization()).toThrow("No matching runtime");
});

test("a command refuses an exposed runtime file", () => {
  using data = credentialDirectory();
  data.launch().publish(port);
  for (const file of data.publishedFiles()) chmodSync(join(data.root, file), 0o644);

  expect(() => data.authorization()).toThrow("private Friction file");
});

test("publishing a server retires an earlier one that never closed", () => {
  using data = credentialDirectory();
  data.launch().publish(port);
  const next = data.launch();

  next.publish(port);

  expect(data.publishedFiles()).toHaveLength(1);
  expect(next.verifyDeveloper(data.authorization())).toBe(true);
});

test("closing an old server cannot unpublish a newer launch on the same port", () => {
  using data = credentialDirectory();
  const closeFirst = data.launch().publish(port);
  const next = data.launch();
  next.publish(port);

  closeFirst();

  expect(next.verifyDeveloper(data.authorization())).toBe(true);
});

test("closing a server unpublishes it", () => {
  using data = credentialDirectory();
  const close = data.launch().publish(port);

  close();

  expect(data.publishedFiles()).toEqual([]);
});

test("a saved grant credential is readable only by its owner", async () => {
  using data = credentialDirectory();

  const { file } = await savedGrant(data);

  expect(statSync(file).mode & 0o777).toBe(0o600);
});

test("a grant header identifies its grant", async () => {
  using data = credentialDirectory();
  const { credentials } = await savedGrant(data);

  const header = bearerOf(credentials.inspect(grantId));

  expect(credentials.verify(header)).toMatchObject({ id: grantId });
});

test("a grant header with another secret is rejected", async () => {
  using data = credentialDirectory();
  const { credentials } = await savedGrant(data);

  expect(credentials.verify(`Bearer ${grantId}.${"a".repeat(64)}`)).toBeUndefined();
});

test("a grant header stops working at the next launch", async () => {
  using data = credentialDirectory();
  const { credentials } = await savedGrant(data);
  const previous = bearerOf(credentials.inspect(grantId));

  expect(data.launch().verify(previous)).toBeUndefined();
});

test.each(exposedFileModes)("a grant credential with mode %s is invalid", async (mode) => {
  using data = credentialDirectory();
  const { credentials, file } = await savedGrant(data);
  chmodSync(file, mode);

  expect(credentials.inspect(grantId)).toEqual({ state: "invalid" });
});

test("a symlinked grant credential is invalid", async () => {
  using data = credentialDirectory();
  const { credentials, file } = await savedGrant(data);
  renameSync(file, data.outside);
  symlinkSync(data.outside, file);

  expect(credentials.inspect(grantId)).toEqual({ state: "invalid" });
});

test("a damaged grant credential is invalid", async () => {
  using data = credentialDirectory();
  const { credentials, file } = await savedGrant(data);
  writeFileSync(file, "a".repeat(63));

  expect(credentials.inspect(grantId)).toEqual({ state: "invalid" });
});

test("a removed grant credential is missing", async () => {
  using data = credentialDirectory();
  const { credentials } = await savedGrant(data);

  await Effect.runPromise(credentials.remove(grantId));

  expect(credentials.inspect(grantId)).toEqual({ state: "missing" });
});
