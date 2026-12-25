import { chmodSync, existsSync, mkdirSync, renameSync, rmSync, symlinkSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { expect, test } from "vite-plus/test";
import { dataDirectory, nothingRunning } from "../../testing/data-directory.ts";
import { listen } from "../../testing/listen.ts";

test("a port conflict stops PostgreSQL and publishes nothing", async () => {
  using data = dataDirectory();
  await using other = createServer();
  const port = await listen(other);

  expect(await data.startupError({ port })).toContain("port is in use");

  expect(data.whatIsRunning()).toEqual(nothingRunning);
}, 20_000);

test("a server that cannot publish its address says so and stops PostgreSQL", async () => {
  using data = dataDirectory();
  // Publishing cannot retire a stale launch that is a directory.
  mkdirSync(join(data.root, `runtime.${"a".repeat(64)}`));

  expect(await data.serveError()).toBe(
    "Cannot publish the server address. Check the Friction data directory.",
  );

  expect(data.whatIsRunning().postgres).toBe(false);
}, 20_000);

test.each(["installed:", "installed:bad", `installed:${"a".repeat(140)}`])(
  "the malformed credential %s is refused before creating a database",
  async (token) => {
    using data = dataDirectory();
    data.writeToken(token);

    expect(await data.startupError()).toContain("private data directory");

    expect(existsSync(data.database)).toBe(false);
  },
);

test("an exposed data directory is refused before creating a database", async () => {
  using data = dataDirectory();
  chmodSync(data.root, 0o755);

  expect(await data.startupError()).toContain("private data directory");

  expect(existsSync(data.database)).toBe(false);
});

test("a symlinked credential is refused before creating its target or a database", async () => {
  using data = dataDirectory();
  const target = join(data.root, "other");
  symlinkSync(target, data.tokenFile);

  expect(await data.startupError()).toContain("private data directory");

  expect(existsSync(target)).toBe(false);
  expect(existsSync(data.database)).toBe(false);
});

test("a symlink to a valid credential is refused", async () => {
  using data = dataDirectory();
  const target = join(data.root, "other");
  data.writeToken(`installed:${"a".repeat(64)}`);
  renameSync(data.tokenFile, target);
  symlinkSync(target, data.tokenFile);

  expect(await data.startupError()).toContain("private data directory");
});

test.each([
  { database: "installed", dev: false },
  { database: "development", dev: true },
])(
  "the $database database refuses the other environment even without its credential",
  async ({ dev }) => {
    using data = dataDirectory();
    await data.startAndStop({ dev });
    rmSync(data.tokenFile);

    expect(await data.startupError({ dev: !dev })).toContain("different environment");

    expect(existsSync(data.tokenFile)).toBe(false);
    expect(data.whatIsRunning()).toEqual(nothingRunning);
  },
  20_000,
);
