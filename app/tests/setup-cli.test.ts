import { mkdtempDisposableSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect } from "effect";
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";
import { executeCli } from "../entrypoints/cli.ts";

beforeEach(() => {
  vi.stubEnv("CODEX_HOME", undefined);
});
afterEach(() => vi.unstubAllEnvs());

async function setup({ args = [] as string[], port = 5219, dev = false } = {}) {
  using local = mkdtempDisposableSync(join(tmpdir(), "friction-setup-"));
  const command = ["setup", "codex", ...args];
  const output = await Effect.runPromise(
    executeCli(join(local.path, "postgres"), command, local.path, port, dev),
  );
  return { output, files: readdirSync(local.path) };
}

test("setup works offline and changes no files", async () => {
  expect((await setup()).files).toEqual([]);
  expect((await setup({ dev: true })).files).toEqual([]);
});

test("setup says where the entry goes and that there can be only one", async () => {
  const { output } = await setup();

  expect(output).toContain("Add or update");
  expect(output).toContain("~/.codex/config.toml");
  expect(output).toContain("Use only one [mcp_servers.friction] block");
  expect(output).toContain("Changing --client replaces the client for all projects");
});

test("the entry connects to the server and asks the helper for credentials", async () => {
  const { output } = await setup({ args: ["--client", "review"] });

  expect(output).toContain("\n[mcp_servers.friction]\n");
  expect(output).toContain("http://127.0.0.1:5219/mcp");
  expect(output).toMatch(/http_headers_helper = .*mcp headers --client review/);
});

test("setup continues with checking the connection and linking a Workspace", async () => {
  const { output } = await setup();

  expect(output).toMatch(/check \/mcp\b.*workspace current/s);
  expect(output).toMatch(/If this project is unlinked.*cli\.ts' init/s);
});

test("setup presents access as optional and says what it covers", async () => {
  const { output } = await setup({ args: ["--client", "review"] });

  expect(output).toMatch(/workspace current.*Optional.*cli\.ts' access grant review/s);
  expect(output).toContain("all projects linked to this Workspace");
  expect(output).toContain("future imports");
});

test("setup offers the skill for the same client", async () => {
  const { output } = await setup({ args: ["--client", "review"] });

  expect(output).toContain("setup codex --install-skill --client review");
});

test("development gets its own entry, which is off until it's asked for", async () => {
  const { output } = await setup({ dev: true });

  expect(output).toContain("Use only one [mcp_servers.friction_dev] block");
  expect(output).toContain("\n[mcp_servers.friction_dev]\n");
  expect(output).not.toContain("[mcp_servers.friction]");
  expect(output).toContain("enabled = false");
  expect(output).toContain("codex -c mcp_servers.friction_dev.enabled=true");
});

test("commands in the development entry reach the development server", async () => {
  const { output } = await setup({ port: 5910, dev: true });

  expect(output).toContain("http://127.0.0.1:5910/mcp");
  expect(output).toContain("FRICTION_DEV_PORT=5910");
  expect(output).toContain("FRICTION_DEV_DATA_DIR=");
  expect(output).toContain("--dev mcp headers --client codex");
  expect(output).toContain("cli.ts' --dev access grant codex");
});

test.for([
  { server: "installed", dev: false, setting: "FRICTION_PORT" },
  { server: "development", dev: true, setting: "FRICTION_DEV_PORT" },
])("setup needs the actual port of the $server server", async ({ dev, setting }) => {
  await expect(setup({ port: 0, dev })).rejects.toContain(`Set ${setting} to the actual port`);
});

test.for(["--workspace=a", "--unsupported"])("setup doesn't accept %s", async (option) => {
  await expect(setup({ args: [option] })).rejects.toContain("Usage");
});
