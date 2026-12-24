import { execFile } from "node:child_process";
import { mkdirSync, mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { Schema } from "effect";
import { assert, expect, test } from "vite-plus/test";
import { connect, probeRuntime } from "../testing/mcp.ts";

async function configuredHeaders(server: Awaited<ReturnType<typeof probeRuntime>>, cwd: string) {
  const setup = await server.run("setup", "codex");
  const encoded = /^http_headers_helper = (.+)$/m.exec(setup)?.[1];
  const helper = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.String))(encoded);
  const { stdout } = await promisify(execFile)("/bin/sh", ["-c", helper], { cwd, timeout: 10000 });
  return Schema.decodeUnknownSync(
    Schema.fromJsonString(Schema.Record(Schema.String, Schema.String)),
  )(stdout);
}

test("Codex helpers keep installed and development grants separate", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-both-"));
  const devRoot = join(data.path, "dev's data");
  const root = join(data.path, "installed");
  await using installed = await probeRuntime(root);
  await using dev = await probeRuntime(devRoot, true);
  const init = async (server: typeof installed) => {
    const workspace = await server.run("init");
    await server.run("access", "grant", "codex");
    return workspace.split("\t")[1];
  };
  const mainId = await init(installed);
  const devId = await init(dev);
  expect(mainId).not.toBe(devId);
  const installedHeaders = await configuredHeaders(installed, root);
  const devHeaders = await configuredHeaders(dev, devRoot);
  await using wrong = await connect(dev.url, installedHeaders);
  const read = { name: "probe", arguments: {} };
  const denied = await wrong.client.callTool(read);
  expect(denied.isError).toBe(true);
  const guidance = JSON.stringify(denied.content);
  expect(guidance).toContain("app/entrypoints/cli.ts");
  expect(guidance).toContain("--dev workspace current");
  expect(guidance).toContain("--dev access status codex");
  expect(guidance).not.toContain(join(import.meta.dirname, "../.."));
  expect(guidance).not.toContain(devRoot);
  await using session = await connect(dev.url, devHeaders);
  expect((await session.client.callTool(read)).structuredContent).toEqual({ id: devId });
  await using other = await connect(installed.url, installedHeaders);
  expect((await other.client.callTool(read)).structuredContent).toEqual({ id: mainId });
  await using reverse = await connect(installed.url, devHeaders);
  expect((await reverse.client.callTool(read)).isError).toBe(true);
}, 20_000);

test.each([false, true])(
  "setup commands work from another project without a global CLI (dev %s)",
  async (dev) => {
    using data = mkdtempDisposableSync(join(tmpdir(), "friction-setup-"));
    const project = join(data.path, "Separate");
    mkdirSync(project);
    await using server = await probeRuntime(join(data.path, "Friction's data $dir"), dev);
    const setup = await server.run("setup", "codex", "--client", "review");
    const run = async (suffix: string) => {
      const line = setup.split("\n").find((text) => text.endsWith(` ${suffix}`));
      assert.isDefined(line, `Missing command for ${suffix}`);
      const { stdout } = await promisify(execFile)("/bin/sh", ["-c", line.trim()], {
        cwd: project,
        env: { PATH: "/usr/bin:/bin", HOME: data.path },
        timeout: 10000,
      });
      return stdout.trim();
    };
    const created = await run("init");
    expect(created).toMatch(/^Separate\s/);
    expect(await run("workspace current")).toBe(created);
    expect(await run("access grant review")).toContain("Workspace Separate");
    expect(await run("access status review")).toContain("Credential ready");
    expect(await server.run("access", "status", "review", "--workspace", "Separate")).toContain(
      "Credential ready",
    );
  },
  30_000,
);
