import { execFile } from "node:child_process";
import { mkdirSync, mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { Schema } from "effect";
import { assert, beforeAll, expect, test } from "vite-plus/test";
import { connect, probeRuntime } from "../testing/mcp.ts";

const Headers = Schema.fromJsonString(Schema.Record(Schema.String, Schema.String));

async function openEnvironment(root: string, dev: boolean) {
  const server = await probeRuntime(root, dev);
  const workspace = await server.run("init");
  await server.run("access", "grant", "codex");
  return { root, server, workspaceId: workspace.split("\t")[1] };
}

type Environment = Awaited<ReturnType<typeof openEnvironment>>;

let installed: Environment;
let development: Environment;

beforeAll(async () => {
  const data = mkdtempDisposableSync(join(tmpdir(), "friction-both-"));
  installed = await openEnvironment(join(data.path, "installed"), false);
  development = await openEnvironment(join(data.path, "dev's data"), true);

  return async () => {
    await development.server[Symbol.asyncDispose]();
    await installed.server[Symbol.asyncDispose]();
    data.remove();
  };
}, 30_000);

async function runShell(command: string, cwd: string, env?: NodeJS.ProcessEnv) {
  const { stdout } = await promisify(execFile)("/bin/sh", ["-c", command], {
    cwd,
    env,
    timeout: 10_000,
  });
  return stdout.trim();
}

async function helperHeaders({ root, server }: Environment) {
  const setup = await server.run("setup", "codex");
  const encoded = /^http_headers_helper = (.+)$/m.exec(setup)?.[1];
  const helper = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.String))(encoded);
  return Schema.decodeUnknownSync(Headers)(await runShell(helper, root));
}

async function readWith(headers: Record<string, string>, { server }: Environment) {
  await using session = await connect(server.url, headers);
  return await session.client.callTool({ name: "probe", arguments: {} });
}

test("the installed helper reads the installed Workspace", async () => {
  const result = await readWith(await helperHeaders(installed), installed);

  expect(result.structuredContent).toEqual({ id: installed.workspaceId });
});

test("the development helper reads the development Workspace", async () => {
  const result = await readWith(await helperHeaders(development), development);

  expect(result.structuredContent).toEqual({ id: development.workspaceId });
});

test("the installed server denies the development helper", async () => {
  const result = await readWith(await helperHeaders(development), installed);

  expect(result.isError).toBe(true);
});

test("the development server denies the installed helper and names its own commands", async () => {
  const result = await readWith(await helperHeaders(installed), development);

  expect(result.isError).toBe(true);
  const guidance = JSON.stringify(result.content);
  expect(guidance).toContain("app/entrypoints/cli.ts");
  expect(guidance).toContain("--dev workspace current");
  expect(guidance).toContain("--dev access status codex");
});

test("a denied client does not learn where Friction or its data is", async () => {
  const { content } = await readWith({}, development);

  const guidance = JSON.stringify(content);
  expect(guidance).toContain("No authorized Friction Workspace");
  expect(guidance).not.toContain(join(import.meta.dirname, "../.."));
  expect(guidance).not.toContain(development.root);
});

test.each([
  { environment: "installed", dev: false },
  { environment: "development", dev: true },
])(
  "the $environment setup commands grant access from another project without a global CLI",
  async ({ dev }) => {
    using data = mkdtempDisposableSync(join(tmpdir(), "friction-setup-"));
    const project = join(data.path, "Separate");
    mkdirSync(project);
    await using server = await probeRuntime(join(data.path, "Friction's data $dir"), dev);
    const setup = await server.run("setup", "codex", "--client", "review");
    const runPrinted = async (suffix: string) => {
      const command = setup.split("\n").find((line) => line.endsWith(` ${suffix}`));
      assert.isDefined(command, `Missing command for ${suffix}`);
      return runShell(command.trim(), project, { PATH: "/usr/bin:/bin", HOME: data.path });
    };

    const workspace = await runPrinted("init");
    expect(workspace).toMatch(/^Separate\s/);
    expect(await runPrinted("workspace current")).toBe(workspace);
    expect(await runPrinted("access grant review")).toContain("Workspace Separate");
    expect(await runPrinted("access status review")).toContain("Credential ready");
  },
  30_000,
);
