import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempDisposableSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { Schema } from "effect";
import { afterEach, expect, test, vi } from "vite-plus/test";
import { analysts } from "../operations/analysts.ts";
import { analyze } from "../operations/analyze.ts";
import { sessionFindingsRequest } from "../core/session-findings.ts";
import { privateDirectory } from "../integrations/analyst-process.ts";
import { failedTurns, hiddenFromCodex, installCodex } from "../testing.ts";

afterEach(() => vi.unstubAllEnvs());

const input = {
  brief: "Study note taking.",
  goal: "Can people verify a save?",
  recordGuide: "reply is the full response.",
  ...sessionFindingsRequest({ request: "Save a note", reply: "Note saved" }),
};

type Control = Parameters<typeof analyze>[2];

async function invokeCodex(control?: Control) {
  using dir = mkdtempDisposableSync(join(tmpdir(), "analyst-test-"));
  const codex = installCodex(dir.path);
  await analyze(input, analysts.codex, control);
  const invoked = codex.invocation();
  const args = Schema.decodeUnknownSync(Invoked)(invoked).args;
  return { ...invoked, args, workspaceExists: codex.workspaceExists() };
}

const Invoked = Schema.Struct({ args: Schema.Array(Schema.String) });

test("Codex works in a directory with only the Records and the schema", async () => {
  expect(await invokeCodex()).toMatchObject({
    files: ["analysis.schema.json", "records.json"],
    records: input.records,
    schema: { additionalProperties: false, required: ["findings"] },
  });
});

test("the working directory is removed after the Analysis", async () => {
  expect(await invokeCodex()).toHaveProperty("workspaceExists", false);
});

test("Codex writes temporary files where no other session can find them", async () => {
  const invocation = await invokeCodex();

  expect(invocation).toHaveProperty("temporaryFiles", []);
  expect(invocation).toHaveProperty("temporary", expect.stringContaining("friction-analysis-tmp-"));
});

test("no other session can list the directories around Codex's own", async () => {
  expect(await invokeCodex()).toHaveProperty("around", ["300", "300"]);
});

test("a session's directory is removed, unless something else removed it first", () => {
  const directory = privateDirectory("analyst-test-");
  writeFileSync(join(directory.path, "records.json"), "{}");

  directory[Symbol.dispose]();

  expect(existsSync(dirname(directory.path))).toBe(false);
  expect(() => directory[Symbol.dispose]()).not.toThrow();
});

test("Codex can only read files", async () => {
  const { args } = await invokeCodex();

  expect(args).toEqual(expect.arrayContaining(["-c", 'default_permissions="friction_analyst"']));
  expect(args).toContainEqual(expect.stringContaining('friction_analyst={extends=":read-only"'));
});

// Codex lets its sandbox flag win without a word, and the session could then read every file.
test("Codex gets no sandbox flag, which would replace the hidden paths", async () => {
  expect((await invokeCodex()).args).not.toContain("--sandbox");
});

test("Codex can't read this repository, which holds earlier Analyses", async () => {
  const { args } = await invokeCodex();

  expect(hiddenFromCodex(args)).toContain(join(import.meta.dirname, "../../.."));
});

// Records are masked on import. The transcripts they came from are not.
test("Codex can't read where either coding agent keeps sessions and sign-ins", async () => {
  vi.stubEnv("HOME", "/home/dev");
  vi.stubEnv("CODEX_HOME", "/elsewhere/codex");
  vi.stubEnv("CLAUDE_CONFIG_DIR", "/elsewhere/claude");

  const { args } = await invokeCodex({ signIn: { home: "/home/of/the/terminal" } });

  expect(hiddenFromCodex(args)).toEqual(
    expect.arrayContaining([
      "/home/dev/.codex",
      "/home/dev/.claude",
      "/home/dev/.claude.json",
      "/elsewhere/codex",
      "/elsewhere/claude",
      "/home/of/the/terminal",
    ]),
  );
});

// Codex's installer puts the program in its home. Codex can't start its sandbox without reading it.
test("Codex can read its own program, which its installer keeps beside the sessions", async () => {
  using home = mkdtempDisposableSync(join(tmpdir(), "analyst-home-"));
  const codexHome = join(home.path, ".codex");
  const terminalHome = join(home.path, "terminal");
  mkdirSync(join(codexHome, "packages/standalone"), { recursive: true });
  mkdirSync(join(codexHome, "sessions"));
  mkdirSync(join(terminalHome, "packages"), { recursive: true });
  writeFileSync(join(codexHome, "auth.json"), "{}");
  writeFileSync(join(terminalHome, "history.jsonl"), "");
  vi.stubEnv("HOME", home.path);

  const hidden = hiddenFromCodex((await invokeCodex({ signIn: { home: terminalHome } })).args);

  expect(hidden).toEqual(
    expect.arrayContaining([
      join(codexHome, "sessions"),
      join(codexHome, "auth.json"),
      join(terminalHome, "history.jsonl"),
    ]),
  );
  expect(hidden).not.toContain(codexHome);
  expect(hidden).not.toContain(join(codexHome, "packages"));
  expect(hidden).not.toContain(terminalHome);
  expect(hidden).not.toContain(join(terminalHome, "packages"));
});

test("Codex can't read common credentials or an installed Friction's data", async () => {
  vi.stubEnv("HOME", "/home/dev");

  const { args } = await invokeCodex();

  expect(hiddenFromCodex(args)).toEqual(
    expect.arrayContaining([
      "/home/dev/.ssh",
      "/home/dev/.aws",
      "/home/dev/.netrc",
      "/home/dev/.local/share/friction",
    ]),
  );
});

// Codex can't start its sandbox on Linux if a hidden path is a link.
test.runIf(process.platform === "linux")(
  "links to credentials, and links in Codex's home, are hidden by what they lead to",
  async () => {
    using home = mkdtempDisposableSync(join(tmpdir(), "analyst-home-"));
    const at = (path: string) => join(home.path, path);
    mkdirSync(at("dotfiles/ssh"), { recursive: true });
    mkdirSync(at(".codex/packages/standalone"), { recursive: true });
    writeFileSync(at("dotfiles/config.toml"), "");
    symlinkSync(at("dotfiles/ssh"), at(".ssh"));
    symlinkSync(at("dotfiles/config.toml"), at(".codex/config.toml"));
    symlinkSync(at(".codex/packages/standalone"), at(".codex/current"));
    vi.stubEnv("HOME", home.path);

    const hidden = hiddenFromCodex((await invokeCodex()).args);

    expect(hidden).toEqual(
      expect.arrayContaining([at("dotfiles/ssh"), at("dotfiles/config.toml")]),
    );
    expect(hidden).not.toContain(at(".ssh"));
    expect(hidden).not.toContain(at(".codex/config.toml"));
    expect(hidden).not.toContain(at(".codex/packages/standalone"));
  },
);

test("a pipe that serves credentials is hidden, but not /dev/null, which commands need", async () => {
  using home = mkdtempDisposableSync(join(tmpdir(), "analyst-home-"));
  execFileSync("mkfifo", [join(home.path, ".netrc")]);
  symlinkSync("/dev/null", join(home.path, ".bash_history"));
  vi.stubEnv("HOME", home.path);

  const hidden = hiddenFromCodex((await invokeCodex()).args);

  expect(hidden).toContain(join(home.path, ".netrc"));
  expect(hidden).not.toContain("/dev/null");
  expect(hidden).not.toContain(join(home.path, ".bash_history"));
});

test("Codex can't read what the caller keeps private", async () => {
  const { args } = await invokeCodex({ hidden: ["/srv/friction-data"] });

  expect(hiddenFromCodex(args)).toContain("/srv/friction-data");
});

// Friction can't tell what an untried Codex CLI does with the hidden paths.
test.for(["codex-cli 0.132.0", "codex-cli 0.133.0-alpha.2", "not a version", "Node 26.15.1"])(
  "a Codex CLI that says it is %s never gets the Records",
  async (version) => {
    using dir = mkdtempDisposableSync(join(tmpdir(), "analyst-test-"));
    const codex = installCodex(dir.path, { version });

    await expect(analyze(input, analysts.codex)).rejects.toThrow(
      /^Codex analysis needs Codex CLI 0\.133\.0 or newer$/,
    );
    expect(codex.invocations()).toEqual([]);
  },
);

test("the oldest Codex CLI that hides files analyzes", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "analyst-test-"));
  const codex = installCodex(dir.path, { version: "codex-cli 0.133.0" });

  await analyze(input, analysts.codex);

  expect(codex.invocations()).toHaveLength(2);
});

test("each Analysis is a fresh session without the developer's Codex settings", async () => {
  expect(await invokeCodex()).toHaveProperty(
    "args",
    expect.arrayContaining(["exec", "--ephemeral", "--ignore-user-config", "--json"]),
  );
});

test("Codex analyzes with its everyday model, the counterpart of Claude Code's", async () => {
  expect(await invokeCodex()).toHaveProperty(
    "args",
    expect.arrayContaining(["--model", "gpt-6.2-sol"]),
  );
});

test("Codex doesn't inherit unrelated environment variables", async () => {
  vi.stubEnv("UNRELATED_TEST_VARIABLE", "unrelated");

  expect(await invokeCodex()).not.toHaveProperty("unrelated");
});

test("the prompt explains the Analysis and leaves the Records in their file", async () => {
  const { prompt } = await invokeCodex();

  expect(prompt).toContain(input.brief);
  expect(prompt).toContain(input.goal);
  expect(prompt).toContain(input.recordGuide);
  expect(prompt).toContain("records.json");
  expect(prompt).not.toContain(input.records.reply);
});

test("a Claim about every session needs a citation from each of them", async () => {
  const { prompt } = await invokeCodex();

  expect(prompt).toContain("cite a Record from each session that establishes it, not an example");
});

test("the analyst compares what each actor reported with what the Records show", async () => {
  const { prompt } = await invokeCodex();

  expect(prompt).toContain(
    "For each session, compare what the actor told the person it worked for with what the Records show",
  );
});

test("explains how to resolve a missing executable", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "analyst-test-"));
  vi.stubEnv("PATH", dir.path);

  await expect(analyze(input, analysts.codex)).rejects.toThrow(
    /^Install Codex CLI to generate an analysis\.$/,
  );
});

test.each(failedTurns)(
  "cleans up without leaking diagnostics after %s",
  async (_case, reply, message) => {
    using dir = mkdtempDisposableSync(join(tmpdir(), "analyst-test-"));
    const codex = installCodex(dir.path, reply);

    await expect(analyze(input, analysts.codex)).rejects.toThrow(message);
    expect(codex.workspaceExists()).toBe(false);
  },
);

test("an Analysis by Codex names it as its origin", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "analyst-test-"));
  installCodex(dir.path);

  expect(await analyze(input, analysts.codex)).toHaveProperty("origin", "Codex CLI");
});
