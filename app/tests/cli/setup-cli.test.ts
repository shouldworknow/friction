import { execFileSync } from "node:child_process";
import { mkdtempDisposableSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect } from "effect";
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";
import { executeCli } from "../../entrypoints/cli.ts";

beforeEach(() => {
  vi.stubEnv("CODEX_HOME", undefined);
  vi.stubEnv("CLAUDE_CONFIG_DIR", undefined);
});
afterEach(() => vi.unstubAllEnvs());

async function setup({ agent = "codex", args = [] as string[], port = 5219, dev = false } = {}) {
  using local = mkdtempDisposableSync(join(tmpdir(), "friction-setup-"));
  const command = ["setup", agent, ...args];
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

const matching = (pattern: RegExp): unknown => expect.stringMatching(pattern);

/** Runs a printed command with a stand-in for `claude`, and returns the arguments it received. */
function claudeArguments(output: string) {
  const command = output.split("\n").find((line) => line.startsWith("  claude ")) ?? "";
  const script = `claude() { printf '%s\\0' "$@"; }\n${command}`;
  return execFileSync("sh", ["-c", script], { encoding: "utf8" }).split("\0").slice(0, -1);
}

test("setup for Claude Code works offline and changes no files", async () => {
  expect((await setup({ agent: "claude" })).files).toEqual([]);
  expect((await setup({ agent: "claude", dev: true })).files).toEqual([]);
});

test("Claude Code gets a server for one project, where the helper can find its Workspace", async () => {
  const { output } = await setup({ agent: "claude", args: ["--client", "review"] });

  const [entry = "", ...command] = claudeArguments(output).toReversed();

  expect(command.toReversed()).toEqual(["mcp", "add-json", "--scope", "local", "friction"]);
  expect(JSON.parse(entry)).toEqual({
    type: "http",
    url: "http://127.0.0.1:5219/mcp",
    headersHelper: matching(/^FRICTION_PORT=5219 .* mcp headers --client review$/),
  });
  expect(output).toContain("each project");
  expect(output).toContain("claude mcp remove --scope local friction");
  expect(output).toMatch(/trust/i);
});

test("setup for Claude Code continues like it does for Codex, with its own client", async () => {
  const { output } = await setup({ agent: "claude" });

  expect(output).toMatch(/Restart Claude Code.*\/mcp\b.*workspace current.*access grant claude/s);
  expect(output).toContain("setup claude --install-skill --client claude");
  expect(output).not.toMatch(/codex/i);
});

test("the development server joins a Claude Code session without being saved", async () => {
  const { output } = await setup({ agent: "claude", port: 5910, dev: true });

  const [option, config = "", ...rest] = claudeArguments(output);

  expect(option).toBe("--mcp-config");
  expect(rest).toEqual([]);
  expect(JSON.parse(config)).toEqual({
    mcpServers: {
      friction_dev: {
        type: "http",
        url: "http://127.0.0.1:5910/mcp",
        headersHelper: matching(/--dev mcp headers --client claude$/),
      },
    },
  });
  expect(output).not.toContain("add-json");
});

test("commands for Claude Code keep a custom configuration directory", async () => {
  vi.stubEnv("CLAUDE_CONFIG_DIR", "/home/dev/it's here");

  const { output } = await setup({ agent: "claude" });

  const directory = "CLAUDE_CONFIG_DIR='/home/dev/it'\\''s here'";
  expect(output).toContain(`${directory} claude mcp add-json`);
  expect(output).toMatch(/CLAUDE_CONFIG_DIR=.* setup claude --install-skill/);
});
