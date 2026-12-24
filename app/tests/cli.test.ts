import { execFile, spawnSync } from "node:child_process";
import { existsSync, mkdtempDisposableSync, writeFileSync } from "node:fs";
import { once } from "node:events";
import { createServer, type Server } from "node:http";
import { promisify } from "node:util";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect } from "effect";
import { serverCredentials } from "../runtime/local/credentials.ts";
import { commandLine, executeCli } from "../entrypoints/cli.ts";
import { expect, test, vi } from "vite-plus/test";

const preload = join(import.meta.dirname, "../testing/client-only.ts");

test.each([
  "app/assembly/server.ts",
  "foundations/database/migrations.ts",
  "interfaces/cli/server.ts",
  "interfaces/cli/workspaces/server.ts",
  "interfaces/cli/access/server.ts",
  "interfaces/cli/import/server.ts",
  "interfaces/cli/sources/server.ts",
  "capabilities/ingestion/index.ts",
  "interfaces/mcp/index.ts",
  "capabilities/workspaces/persistence/workspaces.ts",
])("the CLI test guard rejects a direct import of %s", (file) => {
  const entry = join(import.meta.dirname, "../..", file);
  const result = spawnSync(process.execPath, ["--import", preload, entry], { encoding: "utf8" });
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("CLI client loaded server code: " + file);
});

test("help and setup use the running CLI from another project without loading the server", () => {
  using project = mkdtempDisposableSync(join(tmpdir(), "friction-entry-"));
  const cli = join(import.meta.dirname, "../entrypoints/cli.ts");
  function run(...args: string[]) {
    const result = spawnSync(process.execPath, ["--import", preload, cli, ...args], {
      cwd: project.path,
      encoding: "utf8",
      env: { ...process.env, FRICTION_DATA_DIR: project.path, FRICTION_PORT: "4783" },
    });
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
    return result.stdout;
  }
  const quoted = "'" + cli.replaceAll("'", "'\\''") + "'";
  const help = run("--help");
  expect(help).toContain(quoted + " [--dev] <command>");
  expect(help).toContain("workspace current");
  expect(help).toContain("import codex");
  expect(help).toContain("sources remove");
  const setup = run("setup", "codex");
  expect(setup).toContain(quoted + " mcp headers --client codex");
  expect(setup).toContain(quoted + " serve");
  expect(help).toContain("--install-skill");
  expect(setup).toContain("setup codex --install-skill");
  expect(setup).toContain("list_sources");
  expect(setup).toContain("read_records");
  expect(existsSync(join(project.path, "postgres"))).toBe(false);
});

test("a bad development port gives a short, actionable startup error", () => {
  using project = mkdtempDisposableSync(join(tmpdir(), "friction-args-"));
  const result = spawnSync(process.execPath, [join(import.meta.dirname, "../entrypoints/dev.ts")], {
    env: { ...process.env, FRICTION_DEV_DATA_DIR: project.path, FRICTION_DEV_PORT: "-1" },
    encoding: "utf8",
    timeout: 10000,
  });
  expect(result.status).toBe(1);
  expect(result.stderr.trim()).toMatch(/^[^\n]*port[^\n]*$/);
  expect(existsSync(join(project.path, "postgres"))).toBe(false);
});

function publishRuntime(directory: string, port: number) {
  serverCredentials(join(directory, "postgres"), Buffer.from("b".repeat(64), "hex")).publish(port);
  writeFileSync(join(directory, "developer.token"), "installed:" + "b".repeat(64), { mode: 0o600 });
}

async function listen(server: Server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Missing test port.");
  return address.port;
}

test("the CLI flushes long disclosure warnings before exiting with an error", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-warning-"));
  const warning =
    "Possible prior disclosure in " +
    "src_test.R1, ".repeat(38000) +
    "Review access and rotate credentials.";
  await using api = createServer((_request, response) => {
    response.writeHead(400).end(JSON.stringify({ error: warning }));
  });
  const port = await listen(api);
  publishRuntime(data.path, port);
  const stderr = await promisify(execFile)(
    process.execPath,
    [join(import.meta.dirname, "../entrypoints/cli.ts"), "sources", "list", "--workspace", "Demo"],
    {
      env: { ...process.env, FRICTION_PORT: String(port), FRICTION_DATA_DIR: data.path },
      timeout: 8000,
    },
  ).then(
    () => "",
    (error: { stderr: string }) => error.stderr,
  );
  expect(stderr.length).toBe(warning.length + 1);
  expect(stderr.endsWith("Review access and rotate credentials.\n")).toBe(true);
});

test("Workspace commands connect directly even when Node uses an HTTP proxy", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-proxy-"));
  let proxied = false;
  await using proxy = createServer((_request, response) => {
    proxied = true;
    response.end("[]");
  });
  const proxyUrl = "http://127.0.0.1:" + (await listen(proxy));
  let host;
  await using local = createServer((request, response) => {
    host = request.headers.host;
    response.end("[]");
  });
  const port = await listen(local);
  publishRuntime(data.path, port);
  const cli = join(import.meta.dirname, "../entrypoints/cli.ts");
  const { stdout } = await promisify(execFile)(process.execPath, [cli, "workspace", "list"], {
    cwd: data.path,
    env: {
      NODE_USE_ENV_PROXY: "1",
      HTTP_PROXY: proxyUrl,
      FRICTION_DATA_DIR: data.path,
      FRICTION_PORT: String(port),
    },
    timeout: 10000,
  });
  expect(proxied).toBe(false);
  expect(host).toBe("127.0.0.1:" + port);
  expect(stdout).toContain("No Workspaces");
});

test("help and development startup guidance remain available with invalid settings", async () => {
  try {
    vi.stubEnv("FRICTION_PORT", "-1");
    vi.stubEnv("FRICTION_DEV_PORT", "-1");
    const help = await Effect.runPromise(commandLine([]));
    expect(help).toContain("workspace current");
    expect(help).toContain("import codex");
    expect(help).toContain("sources remove");
    expect(await Effect.runPromise(commandLine(["--dev", "--help"]))).toBe(help);
    expect(await Effect.runPromise(Effect.flip(commandLine(["--dev", "serve"])))).toContain(
      "vp run dev",
    );
    expect(await Effect.runPromise(Effect.flip(commandLine(["init"], true)))).toContain(
      "without arguments",
    );
    expect(await Effect.runPromise(Effect.flip(commandLine([], true)))).toContain("port");
    expect(await Effect.runPromise(Effect.flip(commandLine(["workspace", "list"])))).toContain(
      "port",
    );
  } finally {
    vi.unstubAllEnvs();
  }
});

test("unknown commands and extra server arguments show usage without starting a database", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-args-"));
  try {
    vi.stubEnv("FRICTION_DATA_DIR", data.path);
    vi.stubEnv("FRICTION_PORT", "0");
    const usage = await Effect.runPromise(commandLine(["help"]));
    for (const args of [["unknown"], ["serve", "extra"]]) {
      expect(await Effect.runPromise(Effect.flip(commandLine(args)))).toBe(usage);
    }
    expect(existsSync(join(data.path, "postgres"))).toBe(false);
  } finally {
    vi.unstubAllEnvs();
  }
});

test("the CLI rejects redirected or oversized responses from a replacement listener", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-response-"));
  let redirected = false;
  await using target = createServer((_request, response) => {
    redirected = true;
    response.end("[]");
  });
  const location = "http://127.0.0.1:" + (await listen(target));
  await using server = createServer();
  const port = await listen(server);
  publishRuntime(data.path, port);
  const list = () =>
    Effect.runPromise(
      Effect.flip(executeCli(join(data.path, "postgres"), ["workspace", "list"], data.path, port)),
    );
  server.once("request", (_request, response) => response.writeHead(307, { location }).end());
  expect(await list()).toContain("Cannot reach Friction");
  expect(redirected).toBe(false);
  server.once("request", (_request, response) => response.end(" ".repeat(8 * 1024 * 1024) + "[]"));
  expect(await list()).toContain("Cannot reach Friction");
});

test("only listing Workspaces accepts a collection as a successful response", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-response-"));
  const workspace = { id: "34520f14-fdf4-4f82-b369-636dd91929ad", name: "Harbor" };
  await using server = createServer();
  const port = await listen(server);
  publishRuntime(data.path, port);
  function run(reply: unknown, ...args: string[]) {
    server.once("request", (_request, response) => response.end(JSON.stringify(reply)));
    return executeCli(join(data.path, "postgres"), args, data.path, port);
  }
  const link = ["workspace", "link", "Harbor"];
  for (const reply of [[], [workspace], [workspace, workspace]]) {
    expect(await Effect.runPromise(Effect.flip(run(reply, ...link)))).toContain(
      "Invalid Workspace response",
    );
  }
  expect(await Effect.runPromise(run(workspace, ...link))).toBe("Harbor\t" + workspace.id);
  expect(await Effect.runPromise(Effect.flip(run(workspace, "workspace", "list")))).toContain(
    "Invalid Workspace response",
  );
  expect(await Effect.runPromise(run([], "workspace", "list"))).toContain("No Workspaces");
});
