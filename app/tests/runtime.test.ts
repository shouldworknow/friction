import { once } from "node:events";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  mkdtempDisposableSync,
  writeFileSync,
  renameSync,
  chmodSync,
  symlinkSync,
} from "node:fs";
import { createServer } from "node:http";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { Effect } from "effect";
import { execute } from "@friction/cli";
import { assert, expect, test, vi } from "vite-plus/test";
import { start } from "../assembly/server.ts";
import { localSettings } from "../runtime/local/settings.ts";
import { developerAuthorization, serverCredentials } from "../runtime/local/credentials.ts";

test("closing an old server cannot unpublish a newer launch on the same port", () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-publish-"));
  const directory = join(data.path, "postgres");
  const secret = Buffer.alloc(32, 1);
  writeFileSync(join(data.path, "developer.token"), "installed:" + secret.toString("hex"), {
    mode: 0o600,
  });
  const stopFirst = serverCredentials(directory, secret).publish(4783);
  const next = serverCredentials(directory, secret);
  const stopNext = next.publish(4783);
  stopFirst();
  expect(next.verifyDeveloper(developerAuthorization(directory, 4783, false))).toBe(true);
  stopNext();
  expect(readdirSync(data.path).filter((entry) => entry.startsWith("runtime"))).toEqual([]);
});

test("installed and development settings have independent defaults and overrides", () => {
  try {
    for (const name of [
      "FRICTION_PORT",
      "FRICTION_DEV_PORT",
      "FRICTION_DATA_DIR",
      "FRICTION_DEV_DATA_DIR",
    ])
      vi.stubEnv(name, undefined);
    expect(localSettings(false)).toEqual({
      directory: join(homedir(), ".local/share/friction/postgres"),
      dev: false,
      port: 4783,
    });
    expect(localSettings(true)).toEqual({
      directory: join(import.meta.dirname, "../../.friction/postgres"),
      dev: true,
      port: 4784,
    });
    vi.stubEnv("FRICTION_PORT", "5010");
    vi.stubEnv("FRICTION_DATA_DIR", "/tmp/main");
    vi.stubEnv("FRICTION_DEV_PORT", "0");
    vi.stubEnv("FRICTION_DEV_DATA_DIR", "/tmp/other");
    expect(localSettings(false)).toMatchObject({ directory: "/tmp/main/postgres", port: 5010 });
    expect(localSettings(true)).toMatchObject({ directory: "/tmp/other/postgres", port: 0 });
    for (const port of ["-1", "65536", "", "12e2"]) {
      vi.stubEnv("FRICTION_PORT", port);
      expect(() => localSettings(false)).toThrow(/port/);
    }
    vi.stubEnv("FRICTION_DEV_DATA_DIR", "  ");
    expect(() => localSettings(true)).toThrow(/data directory/);
  } finally {
    vi.unstubAllEnvs();
  }
});

function failure(root: string, port = 0) {
  return Effect.runPromise(Effect.flip(Effect.scoped(start(root, port))));
}

test("a port conflict releases PostgreSQL without publishing another runtime", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-conflict-"));
  await using other = createServer();
  other.listen(0, "127.0.0.1");
  await once(other, "listening");
  const address = other.address();
  assert(address, "Missing test address.");
  assert(typeof address !== "string", "Missing test port.");
  expect(await failure(data.path, address.port)).toContain("port is in use");
  expect(readdirSync(data.path).filter((entry) => entry.startsWith("runtime"))).toEqual([]);
  expect(existsSync(join(data.path, "postgres/postmaster.pid"))).toBe(false);
  expect(other.listening).toBe(true);
}, 20_000);

test("an unwritable runtime file is not reported as a database problem", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-unpublished-"));
  // Publishing cannot retire a stale launch that is a directory.
  mkdirSync(join(data.path, "runtime." + "a".repeat(64)));
  const settings = {
    port: 0,
    dev: false,
    dataRoot: data.path,
    cliPath: "cli.ts",
    devPath: "dev.ts",
    authorization: () => "",
    start: () => start(data.path, 0),
  };
  const message = await Effect.runPromise(Effect.flip(execute(settings, data.path, ["serve"])));
  expect(message).toBe("Cannot publish the server address. Check the Friction data directory.");
  expect(existsSync(join(data.path, "postgres/postmaster.pid"))).toBe(false);
}, 20_000);

test("refuse malformed or exposed credentials before starting PostgreSQL", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-private-"));
  const file = join(data.path, "developer.token");
  for (const text of ["installed:", "installed:bad", "installed:" + "a".repeat(140)]) {
    writeFileSync(file, text, { mode: 0o600 });
    expect(await failure(data.path)).toContain("private data directory");
  }
  chmodSync(data.path, 0o755);
  expect(await failure(data.path)).toContain("private data directory");
  expect(existsSync(join(data.path, "postgres"))).toBe(false);
});

test("refuse a symlinked credential without changing its target", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-link-"));
  const target = join(data.path, "other");
  symlinkSync(target, join(data.path, "developer.token"));
  expect(await failure(data.path)).toContain("private data directory");
  expect(existsSync(target)).toBe(false);
});

function boot(root: string, dev: boolean) {
  return Effect.runPromise(Effect.scoped(start(root, 0, dev)));
}

test.each([true, false])(
  "the database rejects the opposite environment even after credential loss (dev=%s)",
  async (dev) => {
    using data = mkdtempDisposableSync(join(tmpdir(), "friction-identity-"));
    await boot(data.path, dev);
    const file = join(data.path, "developer.token");
    renameSync(file, join(data.path, "original"));
    await expect(boot(data.path, !dev)).rejects.toContain("different environment");
    expect(existsSync(file)).toBe(false);
    expect(readdirSync(data.path).filter((entry) => entry.startsWith("runtime"))).toEqual([]);
    expect(existsSync(join(data.path, "postgres/postmaster.pid"))).toBe(false);
  },
  20_000,
);
