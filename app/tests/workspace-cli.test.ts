import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createServer, IncomingMessage, request as httpRequest } from "node:http";
import { once } from "node:events";
import {
  existsSync,
  mkdirSync,
  mkdtempDisposableSync,
  readdirSync,
  statSync,
  readFileSync,
  chmodSync,
  renameSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { Effect, Exit, Scope } from "effect";
import { assert, expect, test, vi } from "vite-plus/test";
import { developerAuthorization } from "../runtime/local/credentials.ts";
import { start as startRuntime } from "../assembly/server.ts";
import { executeCli } from "../entrypoints/cli.ts";
import { identifyProject } from "@friction/cli/testing";

const cli = join(import.meta.dirname, "../entrypoints/cli.ts");

async function startServer(cwd: string, env: NodeJS.ProcessEnv, dev: boolean) {
  const child = spawn(
    process.execPath,
    dev ? [join(import.meta.dirname, "../entrypoints/dev.ts")] : [cli, "serve"],
    {
      cwd,
      env: { ...env, FRICTION_PORT: "0", FRICTION_DEV_PORT: "0" },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  let log = "";
  child.stderr.on("data", (chunk: Buffer) => {
    log += chunk.toString();
  });
  const exit = once(child, "close");
  const stop = async () => {
    child.kill("SIGINT");
    await exit;
  };
  try {
    const first = await Promise.race([
      once(child.stdout, "data", { signal: AbortSignal.timeout(15_000) }),
      exit,
    ]);
    const port = /http:\/\/127\.0\.0\.1:(\d+)/.exec(String(first[0]))?.[1];
    if (!port) throw new Error("Server failed: " + log);
    env[dev ? "FRICTION_DEV_PORT" : "FRICTION_PORT"] = port;
    return {
      port: Number(port),
      async waitForExit() {
        await once(child, "close", { signal: AbortSignal.timeout(5000) });
        return { code: child.exitCode, stderr: log };
      },
      [Symbol.asyncDispose]: stop,
    };
  } catch (error) {
    await stop();
    throw error;
  }
}

async function startInProcess(database: string) {
  const scope = await Effect.runPromise(Scope.make());
  const close = () => Effect.runPromise(Scope.close(scope, Exit.void));
  try {
    const { url } = await Effect.runPromise(
      Scope.provide(startRuntime(dirname(database), 0), scope),
    );
    return { port: Number(url.port), [Symbol.asyncDispose]: close };
  } catch (error) {
    await close();
    throw error;
  }
}

function sandbox() {
  const temp = mkdtempDisposableSync(join(tmpdir(), "friction-project-"));
  const home = join(temp.path, "user");
  mkdirSync(home, { mode: 0o700 });
  const env = {
    PATH: process.env["PATH"],
    HOME: home,
    FRICTION_PORT: "0",
    FRICTION_DEV_DATA_DIR: join(temp.path, "development"),
  };
  const database = join(home, ".local/share/friction/postgres");
  function run(cwd: string, ...args: string[]) {
    const result = spawnSync(process.execPath, [cli, ...args], {
      cwd,
      env,
      encoding: "utf8",
      timeout: 15_000,
    });
    if (result.error) throw result.error;
    return result;
  }
  function ok(cwd: string, ...args: string[]) {
    const result = run(cwd, ...args);
    assert.strictEqual(result.status, 0, result.stderr);
    return result.stdout.trim();
  }
  function git(cwd: string, ...args: string[]) {
    execFileSync(
      "git",
      [
        "-c",
        "user.name=Tester",
        "-c",
        "user.email=test@example.com",
        "-c",
        "commit.gpgSign=false",
        ...args,
      ],
      { cwd, env, stdio: "pipe" },
    );
  }
  return {
    root: temp.path,
    serve: (dev = false) => startServer(temp.path, env, dev),
    database,
    ok,
    run,
    git,
    home,
    [Symbol.dispose]: () => temp.remove(),
  };
}

test("Workspace commands require the server without starting a database", () => {
  using local = sandbox();
  const result = local.run(local.root, "workspace", "list");
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("cli.ts' serve");
  expect(readdirSync(local.home)).toEqual([]);
});

test("help works offline", () => {
  using local = sandbox();
  expect(local.ok(local.root, "--help")).toContain("serve");
  expect(readdirSync(local.home)).toEqual([]);
});

test("development mode points to the development server when offline", () => {
  using local = sandbox();
  expect(local.run(local.root, "--dev", "workspace", "list").stderr).toContain("dev.ts'");
});

test("init from a linked worktree creates one persistent Workspace for the whole repository", async () => {
  using local = sandbox();
  const repo = join(local.root, "harbor");
  const worktree = join(local.root, "another-checkout");
  local.git(local.root, "init", "-q", repo);
  local.git(repo, "commit", "--allow-empty", "-qm", "start");
  local.git(repo, "worktree", "add", "--detach", "-q", worktree);
  await using server = await local.serve();
  expect(server.port).toBeGreaterThan(0);
  const selected = local.ok(worktree, "init");
  expect(selected).toMatch(/^harbor\s+[\da-f-]{36}$/);
  expect(local.ok(repo, "workspace", "current")).toBe(selected);
  expect(local.ok(repo, "init")).toBe(selected);
  expect(local.ok(worktree, "workspace", "list")).toBe(selected);
}, 40_000);

test("an independent clone needs an explicit link, even when it has the same name", async () => {
  using local = sandbox();
  const repo = join(local.root, "harbor");
  const clone = join(local.root, "elsewhere", "harbor");
  local.git(local.root, "init", "-q", repo);
  local.git(repo, "commit", "--allow-empty", "-qm", "start");
  await using server = await local.serve();
  expect(server.port).toBeGreaterThan(0);
  const initial = local.ok(repo, "init");
  local.git(local.root, "clone", "-q", repo, clone);
  const missing = local.run(clone, "workspace", "current");
  expect(missing.status).toBe(1);
  expect(missing.stderr).toMatch(/cli\.ts' init.*cli\.ts' workspace link/s);
  expect(local.ok(clone, "workspace", "link", "harbor")).toBe(initial);
  expect(local.ok(clone, "workspace", "current")).toBe(initial);
}, 40_000);

test("recovery commands keep the development instance and the requested name", async () => {
  using local = sandbox();
  await using dev = await local.serve(true);
  const current = (...args: string[]) =>
    local.run(local.root, "--dev", "workspace", "current", ...args);
  const missing = current();
  expect(missing.status).toBe(1);
  expect(missing.stderr).toMatch(/cli\.ts' --dev init.*cli\.ts' --dev workspace link <name>/s);
  const unknown = current("--workspace", "friction workspace list");
  expect(unknown.status).toBe(1);
  expect(unknown.stderr).toContain('Unknown Workspace "friction workspace list"');
  expect(unknown.stderr).toContain("FRICTION_DEV_PORT=" + dev.port);
  expect(unknown.stderr).toContain("cli.ts' --dev workspace list");
}, 20_000);

test("creating and selecting a named Workspace leaves the directory's default unchanged", async () => {
  using local = sandbox();
  const dir = join(local.root, "web");
  mkdirSync(dir);
  await using server = await startInProcess(local.database);
  const run = (...args: string[]) =>
    Effect.runPromise(executeCli(local.database, args, dir, server.port));
  expect(await run("workspace", "list")).toContain("No Workspaces");
  const initial = await run("init");
  expect(initial).toMatch(/^web\s/);
  const other = await run("workspace", "create", "Review team");
  expect(other).toMatch(/^Review team\s/);
  expect(await run("workspace", "current", "--workspace", "Review team")).toBe(other);
  expect(await run("--workspace=Review team", "workspace", "current")).toBe(other);
  expect(await run("workspace", "current")).toBe(initial);
  expect((await run("workspace", "list")).split("\n")).toEqual([other, initial]);
}, 20_000);

test("invalid workspace arguments cannot create a database or change a project link", async () => {
  using local = sandbox();
  const database = join(local.home, "postgres");
  for (const args of [
    ["init", "extra"],
    ["workspace", "init"],
    ["workspace"],
    ["workspace", "list", "extra"],
    ["workspace", "create"],
    ["workspace", "link", ""],
    ["workspace", "link", "one", "two"],
    ["workspace", "current", "--workspace"],
    ["workspace", "current", "--workspace=a", "--workspace=b"],
    ["init", "--workspace", "other"],
    ["workspace", "list", "--unknown"],
  ]) {
    const failure = await Effect.runPromise(Effect.flip(executeCli(database, args, local.root)));
    expect(failure).toContain("Usage");
  }
  expect(existsSync(database)).toBe(false);
});

test("a broken Git directory cannot silently become an unrelated directory association", async () => {
  using local = sandbox();
  const nested = join(local.root, "web", "nested");
  mkdirSync(nested, { recursive: true });
  writeFileSync(join(local.root, "web", ".git"), "gitdir: ../missing\n");
  const error = await Effect.runPromise(
    Effect.flip(executeCli(join(local.home, "postgres"), ["init"], nested)),
  );
  expect(error).toContain("identify the current project");
});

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

test("replacing a repository in the same location cannot reuse the previous project's link", async () => {
  using local = sandbox();
  const dir = join(local.root, "same-location");
  local.git(local.root, "init", "-q", dir);
  await using server = await startInProcess(local.database);
  const run = (...args: string[]) => executeCli(local.database, args, dir, server.port);
  const original = await Effect.runPromise(run("init"));
  renameSync(dir, join(local.root, "previous"));
  local.git(local.root, "init", "-q", dir);
  expect(await Effect.runPromise(Effect.flip(run("workspace", "current")))).toContain(
    "cli.ts' init",
  );
  expect(await Effect.runPromise(run("init"))).toMatch(/^same-location-2\s/);
  expect(await Effect.runPromise(run("workspace", "link", "same-location"))).toBe(original);
}, 20_000);

test("Git warnings and filesystem boundaries still allow ordinary project directories", () => {
  using local = sandbox();
  const project = join(local.root, "external");
  mkdirSync(project);
  const git = join(local.root, "git");
  writeFileSync(
    git,
    `#!/bin/sh
echo 'git: warning: using /tmp' >&2
echo 'fatal: not a git repository (or any parent up to mount point /)' >&2
exit 128
`,
    { mode: 0o700 },
  );
  vi.stubEnv("PATH", local.root);
  try {
    expect(identifyProject(project).name).toBe("external");
  } finally {
    vi.unstubAllEnvs();
  }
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

test("the server reuses a private credential and a persistent catalog across restarts", async () => {
  using local = sandbox();
  const file = join(local.home, ".local/share/friction/developer.token");
  const pid = join(local.database, "postmaster.pid");
  const first = async () => {
    await using server = await local.serve();
    expect(existsSync(pid)).toBe(true);
    expect(statSync(file).mode & 0o777).toBe(0o600);
    const init = () =>
      Effect.runPromise(executeCli(local.database, ["init"], local.root, server.port));
    const [one, two] = await Promise.all([init(), init()]);
    expect(one).toEqual(two);
    return {
      workspace: one,
      authorization: developerAuthorization(local.database, server.port, false),
    };
  };
  const { workspace, authorization } = await first();
  expect(existsSync(pid)).toBe(false);
  const old = readFileSync(file);
  expect(local.run(local.root, "workspace", "current").stderr).toContain("cli.ts' serve");
  await using again = await local.serve();
  const denied = await fetch("http://127.0.0.1:" + again.port + "/api/workspaces", {
    method: "POST",
    headers: { authorization, "content-type": "application/json" },
    body: '{"action":"list"}',
  });
  expect(denied.status).toBe(401);
  await denied.body?.cancel();
  expect(readFileSync(file).equals(old)).toBe(true);
  expect(local.ok(local.root, "workspace", "current")).toBe(workspace);
}, 40_000);

test("installed and development servers isolate Workspaces and reject each other's credentials", async () => {
  using local = sandbox();
  await using installed = await local.serve();
  await using dev = await local.serve(true);
  const development = join(local.root, "development", "postgres");
  const devList = () => local.ok(local.root, "--dev", "workspace", "list");
  local.ok(local.root, "workspace", "create", "Installed");
  expect(devList()).toContain("cli.ts' --dev init");
  expect(local.ok(local.root, "--dev", "workspace", "create", "Development")).toMatch(
    /^Development\s/,
  );
  expect(local.ok(local.root, "workspace", "list")).toMatch(/^Installed\s+[\da-f-]+$/);
  for (const [port, authorization] of [
    [dev.port, developerAuthorization(local.database, installed.port, false)],
    [installed.port, developerAuthorization(development, dev.port, true)],
  ] as const) {
    const response = await fetch("http://127.0.0.1:" + port + "/api/workspaces", {
      method: "POST",
      headers: { authorization, "content-type": "application/json" },
      body: '{"action":"list"}',
    });
    expect(response.status).toBe(401);
    await response.body?.cancel();
  }
  for (const { port } of [installed, dev]) {
    expect((await fetch("http://127.0.0.1:" + port + "/mcp")).status).toBe(405);
    expect((await fetch("http://127.0.0.1:" + port + "/prototype/mcp")).status).toBe(404);
  }
}, 40_000);

test("only authenticated, valid CLI requests can change Workspaces", async () => {
  using local = sandbox();
  await using server = await startInProcess(local.database);
  const url = "http://127.0.0.1:" + server.port + "/api/workspaces";
  const file = join(local.home, ".local/share/friction/developer.token");
  const authorization = developerAuthorization(local.database, server.port, false);
  const request = async (
    headers: Record<string, string>,
    body = '{"action":"create","name":"Secret"}',
  ) => {
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body,
    });
    await response.body?.cancel();
    return response.status;
  };
  const wrongHost = httpRequest(url, {
    method: "POST",
    headers: { host: "other.example", authorization },
  });
  const response = once(wrongHost, "response");
  wrongHost.end();
  const denied: unknown = (await response)[0];
  assert(denied instanceof IncomingMessage);
  denied.resume();
  expect(denied.statusCode).toBe(403);
  expect(await request({})).toBe(401);
  expect(await request({ authorization: "Bearer " + "0".repeat(64) })).toBe(401);
  expect(await request({ authorization, origin: "https://example.org" })).toBe(403);
  expect(await request({ authorization, "content-type": "text/plain" })).toBe(415);
  expect(await request({ authorization }, "{")).toBe(400);
  expect(await request({ authorization }, '{"action":"list","other":1}')).toBe(400);
  expect(
    await request(
      { authorization },
      JSON.stringify({ action: "create", name: " ".repeat(20_000) + "Large" }),
    ),
  ).toBe(400);
  const list = () => executeCli(local.database, ["workspace", "list"], local.root, server.port);
  expect(await Effect.runPromise(list())).toContain("No Workspaces");
  writeFileSync(file, "installed:" + "f".repeat(64));
  expect(await Effect.runPromise(Effect.flip(list()))).toContain("rejected");
  chmodSync(file, 0o644);
  expect(await Effect.runPromise(Effect.flip(list()))).toContain("private data directory");
}, 25_000);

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

test("an incomplete .git directory cannot link the parent repository or the current directory", async () => {
  using local = sandbox();
  const parent = join(local.root, "app");
  const child = join(parent, "service");
  const src = join(child, "src");
  mkdirSync(src, { recursive: true });
  local.git(child, "init", "-q");
  renameSync(join(child, ".git", "HEAD"), join(child, ".git", "saved"));
  expect(() => identifyProject(src)).toThrow(/project/);

  local.git(parent, "init", "-q");
  await using server = await startInProcess(local.database);
  const run = (cwd: string, ...args: string[]) =>
    executeCli(local.database, args, cwd, server.port);
  const original = await Effect.runPromise(run(parent, "init"));
  await Effect.runPromise(run(parent, "workspace", "create", "Other"));
  expect(await Effect.runPromise(Effect.flip(run(src, "workspace", "link", "Other")))).toContain(
    "identify the current project",
  );
  expect(await Effect.runPromise(run(parent, "workspace", "current"))).toBe(original);
}, 20_000);

test("a bare repository cannot mask a damaged checkout beneath it", () => {
  using local = sandbox();
  const bare = join(local.root, "harbor.git");
  const child = join(bare, "service");
  local.git(local.root, "init", "--bare", "-q", bare);
  local.git(bare, "init", "-q", child);
  expect(identifyProject(bare).name).toBe("harbor.git");
  expect(identifyProject(child).name).toBe("service");
  renameSync(join(child, ".git", "HEAD"), join(child, ".git", "saved"));
  expect(() => identifyProject(child)).toThrow(/project/);
});
