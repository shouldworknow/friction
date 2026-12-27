import { execFile, spawnSync } from "node:child_process";
import { existsSync, mkdtempDisposableSync, writeFileSync } from "node:fs";
import { createServer, type RequestListener } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { Effect } from "effect";
import { afterEach, expect, test, vi } from "vite-plus/test";
import { commandLine, developmentServer, executeCli } from "../../entrypoints/cli.ts";
import { serverCredentials } from "../../runtime/local/credentials.ts";
import { listen } from "../../testing/listen.ts";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const cli = join(import.meta.dirname, "../../entrypoints/cli.ts");
const clientOnly = join(import.meta.dirname, "../../testing/client-only.ts");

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
  const entry = join(import.meta.dirname, "../../..", file);
  const result = spawnSync(process.execPath, ["--import", clientOnly, entry], { encoding: "utf8" });
  expect(result.status).toBe(1);
  expect(result.stderr).toContain(`CLI client loaded server code: ${file}`);
});

function runInAnotherProject(...args: string[]) {
  using project = mkdtempDisposableSync(join(tmpdir(), "friction-entry-"));
  const { status, stdout, stderr } = spawnSync(
    process.execPath,
    ["--import", clientOnly, cli, ...args],
    {
      cwd: project.path,
      encoding: "utf8",
      env: { ...process.env, FRICTION_DATA_DIR: project.path, FRICTION_PORT: "4783" },
    },
  );
  return { status, stdout, stderr, startedDatabase: existsSync(join(project.path, "postgres")) };
}

test.for(["--help", "setup codex"])(
  "'%s' works in another project without the server or its database",
  (command) => {
    expect(runInAnotherProject(...command.split(" "))).toMatchObject({
      status: 0,
      stderr: "",
      startedDatabase: false,
    });
  },
);

const quotedCli = `'${cli.replaceAll("'", "'\\''")}'`;

test("help in another project shows how to run this CLI from there", () => {
  expect(runInAnotherProject("--help").stdout).toContain(`${quotedCli} [--dev] <command>`);
});

test("the commands that setup prints in another project run this CLI", () => {
  const { stdout } = runInAnotherProject("setup", "codex");

  expect(stdout).toContain(`${quotedCli} mcp headers --client codex`);
  expect(stdout).toContain(`${quotedCli} serve`);
  expect(stdout).toContain(`${quotedCli} setup codex --install-skill`);
});

test("setup names the tools that Codex can discover", () => {
  const { stdout } = runInAnotherProject("setup", "codex");

  expect(stdout).toContain("list_sources");
  expect(stdout).toContain("read_records");
});

const run = (...args: string[]) => Effect.runPromise(commandLine(args));

test("help lists the commands, even with invalid settings", async () => {
  vi.stubEnv("FRICTION_PORT", "-1");

  const help = await run();

  expect(help).toContain("workspace current");
  expect(help).toContain("import <codex|claude>");
  expect(help).toContain("sources remove");
  expect(help).toContain("--install-skill");
});

test("help is the same for development, even with invalid settings", async () => {
  vi.stubEnv("FRICTION_DEV_PORT", "-1");

  expect(await run("--dev", "--help")).toBe(await run());
});

test("a command reports an invalid port", async () => {
  vi.stubEnv("FRICTION_PORT", "-1");

  await expect(run("workspace", "list")).rejects.toContain("port");
});

test("serving with --dev points to the development server, even with invalid settings", async () => {
  vi.stubEnv("FRICTION_DEV_PORT", "-1");

  await expect(run("--dev", "serve")).rejects.toContain("vp run dev");
});

test("the development server refuses arguments before reading its settings", async () => {
  vi.stubEnv("FRICTION_DEV_PORT", "-1");

  await expect(Effect.runPromise(developmentServer(["init"]))).rejects.toContain(
    "without arguments",
  );
});

test("starting the development server with an invalid port prints one line and no database", () => {
  using project = mkdtempDisposableSync(join(tmpdir(), "friction-args-"));
  const result = spawnSync(
    process.execPath,
    [join(import.meta.dirname, "../../entrypoints/dev.ts")],
    {
      env: { ...process.env, FRICTION_DEV_DATA_DIR: project.path, FRICTION_DEV_PORT: "-1" },
      encoding: "utf8",
      timeout: 10_000,
    },
  );

  expect(result.status).toBe(1);
  expect(result.stderr.trim()).toMatch(/^[^\n]*port[^\n]*$/);
  expect(existsSync(join(project.path, "postgres"))).toBe(false);
});

test.for(["unknown", "serve extra"])(
  "'%s' shows usage without starting a database",
  async (command) => {
    using data = mkdtempDisposableSync(join(tmpdir(), "friction-args-"));
    vi.stubEnv("FRICTION_DATA_DIR", data.path);
    vi.stubEnv("FRICTION_PORT", "0");

    await expect(run(...command.split(" "))).rejects.toContain("Usage");

    expect(existsSync(join(data.path, "postgres"))).toBe(false);
  },
);

async function openServer(answer: RequestListener) {
  await using setup = new AsyncDisposableStack();
  const directory = setup.use(mkdtempDisposableSync(join(tmpdir(), "friction-server-"))).path;
  const port = await listen(setup.use(createServer(answer)));
  const secret = "b".repeat(64);
  serverCredentials(directory, Buffer.from(secret, "hex")).publish(port);
  writeFileSync(join(directory, "developer.token"), `installed:${secret}`, { mode: 0o600 });
  const opened = setup.move();

  return {
    port,
    directory,
    run: (...args: string[]) => Effect.runPromise(executeCli(directory, args, directory, port)),
    runProcess: (args: string[], env: NodeJS.ProcessEnv = {}) =>
      promisify(execFile)(process.execPath, [cli, ...args], {
        cwd: directory,
        env: { ...env, FRICTION_PORT: String(port), FRICTION_DATA_DIR: directory },
        timeout: 10_000,
      }),
    [Symbol.asyncDispose]: () => opened.disposeAsync(),
  };
}

test("a malformed credential is named instead of reported as an unreachable server", async () => {
  await using server = await openServer((_request, response) => response.end());
  writeFileSync(join(server.directory, "developer.token"), "installed:synthetic");

  await expect(server.run("workspace", "list")).rejects.toContain("credential is malformed");
});

test("a long error is printed in full before the CLI exits", async () => {
  const error = `Possible prior disclosure in ${"src_test.R1, ".repeat(38_000)}Rotate credentials.`;
  await using server = await openServer((_request, response) => {
    response.writeHead(400).end(JSON.stringify({ error }));
  });

  const failed = server.runProcess(["sources", "list", "--workspace", "Demo"]);

  await expect(failed).rejects.toMatchObject({ stderr: `${error}\n` });
});

test("the CLI connects to Friction directly even when Node uses an HTTP proxy", async () => {
  const hosts: unknown[] = [];
  await using server = await openServer((request, response) => {
    hosts.push(request.headers.host);
    response.end("[]");
  });
  const proxied = vi.fn<RequestListener>((_request, response) => response.end("[]"));
  await using proxy = createServer(proxied);

  const { stdout } = await server.runProcess(["workspace", "list"], {
    NODE_USE_ENV_PROXY: "1",
    HTTP_PROXY: `http://127.0.0.1:${await listen(proxy)}`,
  });

  expect(stdout).toContain("No Workspaces");
  expect(hosts).toEqual([`127.0.0.1:${server.port}`]);
  expect(proxied).not.toHaveBeenCalled();
});

test("the CLI doesn't follow a redirect", async () => {
  const redirected = vi.fn<RequestListener>((_request, response) => response.end("[]"));
  await using target = createServer(redirected);
  const location = `http://127.0.0.1:${await listen(target)}`;
  await using server = await openServer((_request, response) => {
    response.writeHead(307, { location }).end();
  });

  await expect(server.run("workspace", "list")).rejects.toContain("Cannot reach Friction");

  expect(redirected).not.toHaveBeenCalled();
});

test("the CLI refuses a response over 8 MB", async () => {
  await using server = await openServer((_request, response) => {
    response.end(`${" ".repeat(8 * 1024 * 1024)}[]`);
  });

  await expect(server.run("workspace", "list")).rejects.toContain("Cannot reach Friction");
});

test("a refusal the CLI can't read points to the server's version", async () => {
  await using server = await openServer((_request, response) => {
    response.writeHead(400).end(JSON.stringify({ failure: { _tag: "FromAnotherVersion" } }));
  });

  await expect(server.run("workspace", "list")).rejects.toMatch(
    /different versions.*Restart the server/s,
  );
});

/** Makes each wait for the server last a moment, however long the CLI asked for. */
function waitBriefly() {
  const timeout = AbortSignal.timeout.bind(AbortSignal);
  vi.spyOn(AbortSignal, "timeout").mockImplementation(() => timeout(300));
}

test("a server that accepts a request and never answers is reported as unreachable", async () => {
  await using server = await openServer(() => {});
  waitBriefly();

  await expect(server.run("workspace", "list")).rejects.toContain("Cannot reach Friction");
});

// The server answered a moment before, so the port and the data directory are right.
test("analyze says that the Analysis took too long when it stops waiting for one", async () => {
  vi.spyOn(process.stderr, "write").mockReturnValue(true);
  const planned = JSON.stringify({ workspace: "Demo", sources: 1, records: 2 });
  const planOnly = vi.fn<RequestListener>().mockImplementationOnce((_request, response) => {
    response.end(planned);
  });
  await using server = await openServer(planOnly);
  waitBriefly();

  await expect(server.run("analyze", "--codex", "--workspace", "Demo")).rejects.toBe(
    "The Analysis didn't finish within 13 minutes, so the CLI stopped waiting and Friction ended it. Run it again with fewer Sources or a narrower question.",
  );
});

const workspace = { id: "34520f14-fdf4-4f82-b369-636dd91929ad", name: "Harbor" };

const answering = (reply: unknown) =>
  openServer((_request, response) => response.end(JSON.stringify(reply)));

test.for([
  { reply: "an empty list", body: [] },
  { reply: "a list of one", body: [workspace] },
  { reply: "a list of several", body: [workspace, workspace] },
])("linking a Workspace doesn't accept $reply as the response", async ({ body }) => {
  await using server = await answering(body);

  await expect(server.run("workspace", "link", "Harbor")).rejects.toContain(
    "Could not read the response",
  );
});

test("listing Workspaces doesn't accept a single one as the response", async () => {
  await using server = await answering(workspace);

  await expect(server.run("workspace", "list")).rejects.toContain("Could not read the response");
});

test("an empty list of Workspaces says so", async () => {
  await using server = await answering([]);

  expect(await server.run("workspace", "list")).toContain("No Workspaces");
});
