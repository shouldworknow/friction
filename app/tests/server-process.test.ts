import { spawnSync } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, symlinkSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { Effect } from "effect";
import { assert, expect, test } from "vite-plus/test";
import { executeCli } from "../entrypoints/cli.ts";
import { developerAuthorization } from "../runtime/local/credentials.ts";
import { cli, sandbox } from "../testing/sandbox.ts";

const listStatus = async (port: number, authorization: string) => {
  const response = await fetch(`http://127.0.0.1:${port}/api/workspaces`, {
    method: "POST",
    headers: { authorization, "content-type": "application/json" },
    body: '{"action":"list"}',
  });
  await response.body?.cancel();
  return response.status;
};

test("a database symlink cannot redirect a command into another user's directory", async () => {
  using local = sandbox();
  const database = local.database;
  mkdirSync(join(database, ".."), { recursive: true, mode: 0o700 });
  const unrelated = join(local.root, "unrelated");
  mkdirSync(unrelated, { mode: 0o700 });
  symlinkSync(unrelated, database, "dir");
  const result = local.run(local.root, "serve");
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("private data directory");
  expect(readdirSync(unrelated)).toEqual([]);
});

test("losing PostgreSQL stops the server and allows the same Workspace to restart", async () => {
  using local = sandbox();
  await using first = await local.serve();
  const workspace = local.ok(local.root, "init");
  const pid = Number.parseInt(readFileSync(join(local.database, "postmaster.pid"), "utf8"), 10);
  assert(pid > 1);
  const closed = first.waitForExit();
  process.kill(pid, "SIGINT");
  const { code, stderr } = await closed;
  expect(code).toBe(1);
  expect(stderr).toContain("PostgreSQL stopped");
  expect(readdirSync(dirname(local.database)).filter((file) => file.startsWith("runtime"))).toEqual(
    [],
  );
  await using next = await local.serve();
  expect(next.port).toBeGreaterThan(0);
  expect(local.ok(local.root, "workspace", "current")).toBe(workspace);
}, 20_000);

test("only the current user can read the developer credential", async () => {
  using local = sandbox();
  await using servers = new AsyncDisposableStack();
  servers.use(await local.serve());

  expect(statSync(join(dirname(local.database), "developer.token")).mode & 0o777).toBe(0o600);
}, 20_000);

test("two simultaneous inits create one Workspace", async () => {
  using local = sandbox();
  await using server = await local.serve();
  const init = () =>
    Effect.runPromise(executeCli(local.database, ["init"], local.root, server.port));

  const [first, second] = await Promise.all([init(), init()]);

  expect(first).toBe(second);
}, 20_000);

test("stopping the server stops PostgreSQL and takes commands offline", async () => {
  using local = sandbox();
  const pid = join(local.database, "postmaster.pid");
  {
    await using servers = new AsyncDisposableStack();
    servers.use(await local.serve());
    expect(existsSync(pid)).toBe(true);
  }

  expect(existsSync(pid)).toBe(false);
  expect(local.run(local.root, "workspace", "current").stderr).toContain("cli.ts' serve");
}, 20_000);

test("a restart keeps the Workspaces and the saved credential, but not what was sent", async () => {
  using local = sandbox();
  const file = join(dirname(local.database), "developer.token");
  async function initBeforeRestart() {
    await using server = await local.serve();
    return {
      workspace: local.ok(local.root, "init"),
      saved: readFileSync(file, "utf8"),
      sent: developerAuthorization(local.database, server.port, false),
    };
  }
  const { workspace, saved, sent } = await initBeforeRestart();

  await using restarted = await local.serve();

  expect(local.ok(local.root, "workspace", "current")).toBe(workspace);
  expect(readFileSync(file, "utf8")).toBe(saved);
  expect(await listStatus(restarted.port, sent)).toBe(401);
}, 40_000);

test("installed and development servers keep separate Workspaces", async () => {
  using local = sandbox();
  await using servers = new AsyncDisposableStack();
  servers.use(await local.serve());
  servers.use(await local.serve(true));

  local.ok(local.root, "workspace", "create", "Installed");
  expect(local.ok(local.root, "--dev", "workspace", "list")).toContain("cli.ts' --dev init");

  local.ok(local.root, "--dev", "workspace", "create", "Development");
  expect(local.ok(local.root, "workspace", "list")).toMatch(/^Installed\s+[\da-f-]+$/);
}, 40_000);

test("installed and development servers reject each other's credentials", async () => {
  using local = sandbox();
  await using installed = await local.serve();
  await using dev = await local.serve(true);
  const development = join(local.root, "development", "postgres");

  const fromInstalled = developerAuthorization(local.database, installed.port, false);
  const fromDevelopment = developerAuthorization(development, dev.port, true);

  expect(await listStatus(dev.port, fromInstalled)).toBe(401);
  expect(await listStatus(installed.port, fromDevelopment)).toBe(401);
}, 40_000);

test.each([
  { server: "installed", dev: false },
  { server: "development", dev: true },
])(
  "the $server server offers MCP but not the retired prototype",
  async ({ dev }) => {
    using local = sandbox();
    await using server = await local.serve(dev);
    const status = async (path: string) =>
      (await fetch(`http://127.0.0.1:${server.port}${path}`)).status;

    expect(await status("/mcp")).toBe(405);
    expect(await status("/prototype/mcp")).toBe(404);
  },
  20_000,
);

test("stopping Friction leaves no reusable access for a different listener on the port", async () => {
  using local = sandbox();
  const start = async () => {
    await using server = await local.serve();
    return server.port;
  };
  const port = await start();
  let contacted = false;
  await using replacement = createServer((_request, response) => {
    contacted = true;
    response.writeHead(401).end();
  });
  replacement.listen(port, "127.0.0.1");
  await once(replacement, "listening");
  const failed = await Effect.runPromise(
    Effect.flip(executeCli(local.database, ["workspace", "list"], local.root, port)),
  );
  expect(contacted).toBe(false);
  expect(failed).toContain("cli.ts' serve");
}, 25_000);

test("an installed server rejects a directory previously used for development", async () => {
  using local = sandbox();
  {
    await using dev = await local.serve(true);
    expect(dev.port).toBeGreaterThan(0);
  }
  const attempt = spawnSync(process.execPath, [cli, "serve"], {
    cwd: local.root,
    encoding: "utf8",
    timeout: 6000,
    env: {
      PATH: process.env["PATH"],
      HOME: local.home,
      FRICTION_PORT: "0",
      FRICTION_DATA_DIR: join(local.root, "development"),
    },
  });
  expect(attempt.stderr).toContain("different environment");
  expect(attempt.status).toBe(1);
}, 25_000);
