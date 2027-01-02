import { existsSync, mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Schema } from "effect";
import { afterEach, expect, test, vi } from "vite-plus/test";
import { analysts } from "../operations/analysts.ts";
import { analyze } from "../operations/analyze.ts";
import { sessionFindingsRequest } from "../core/session-findings.ts";
import { analysisCiting, answered, installClaude } from "../testing.ts";

afterEach(() => vi.unstubAllEnvs());

const input = {
  brief: "Study note taking.",
  goal: "Can people verify a save?",
  recordGuide: "reply is the full response.",
  ...sessionFindingsRequest({ request: "Save a note", reply: "Note saved" }),
};
const analysis = analysisCiting("reply", "It saved.");
type Control = Parameters<typeof analyze>[2];

async function invokeClaude(control?: Control) {
  using claude = installClaude({ events: [answered(analysis)] });
  await analyze(input, analysts.claude, control);
  const invoked = claude.invocation();
  const verification = claude.verification();
  const option = (name: string) => invoked.args[invoked.args.indexOf(name) + 1] ?? "";
  return {
    ...invoked,
    option,
    verification,
    workspaceExists: existsSync(invoked.cwd),
    temporaryExists: existsSync(invoked.temporary),
  };
}

test("Claude Code works in a directory that holds only the Records", async () => {
  const { files, records, prompt } = await invokeClaude();

  expect(files).toEqual(["records.json"]);
  expect(records).toEqual(input.records);
  expect(prompt).toContain(input.goal);
});

test("the session that checks the draft reads it beside the Records", async () => {
  const { verification } = await invokeClaude();

  expect(verification.files).toEqual(["draft.json", "records.json"]);
  expect(verification.draft).toEqual(analysis);
  expect(verification.records).toEqual(input.records);
});

test("Claude Code must answer in the form the Analysis requires", async () => {
  const { option } = await invokeClaude();

  expect(JSON.parse(option("--json-schema"))).toEqual(input.request.schema);
});

test("Claude Code's shell can run any command because a sandbox keeps the directory read-only", async () => {
  const { option, cwd } = await invokeClaude();

  expect(option("--allowed-tools")).toBe("Bash");
  expect(JSON.parse(option("--settings"))).toMatchObject({
    sandbox: {
      enabled: true,
      failIfUnavailable: true,
      allowUnsandboxedCommands: false,
      filesystem: { denyWrite: [cwd] },
    },
  });
});

const Settings = Schema.Struct({
  sandbox: Schema.Struct({
    filesystem: Schema.Struct({ denyRead: Schema.Array(Schema.String) }),
  }),
});

/** The paths a Claude Code session was started unable to read. */
const hiddenFromClaude = (settings: string) =>
  Schema.decodeUnknownSync(Schema.fromJsonString(Settings))(settings).sandbox.filesystem.denyRead;

test("Claude Code can't read this repository, which holds earlier Analyses", async () => {
  const { option } = await invokeClaude();

  expect(hiddenFromClaude(option("--settings"))).toContain(join(import.meta.dirname, "../../.."));
});

// Records are masked on import. The transcripts they came from are not.
test("Claude Code can't read where either coding agent keeps sessions and sign-ins", async () => {
  vi.stubEnv("HOME", "/home/dev");
  vi.stubEnv("CODEX_HOME", "/elsewhere/codex");
  vi.stubEnv("CLAUDE_CONFIG_DIR", "/elsewhere/claude");

  const { option } = await invokeClaude({ signIn: { home: "/home/of/the/terminal" } });

  expect(hiddenFromClaude(option("--settings"))).toEqual(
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

test("Claude Code can't read common credentials or an installed Friction's data", async () => {
  vi.stubEnv("HOME", "/home/dev");

  const { option } = await invokeClaude();

  expect(hiddenFromClaude(option("--settings"))).toEqual(
    expect.arrayContaining([
      "/home/dev/.ssh",
      "/home/dev/.aws",
      "/home/dev/.netrc",
      "/home/dev/.local/share/friction",
    ]),
  );
});

test("Claude Code can't read what the caller keeps private", async () => {
  const { option } = await invokeClaude({ hidden: ["/srv/friction-data"] });

  expect(hiddenFromClaude(option("--settings"))).toContain("/srv/friction-data");
});

test("each Analysis is a fresh session without the developer's Claude Code settings", async () => {
  const { args } = await invokeClaude();

  expect(args).toEqual(
    expect.arrayContaining(["--print", "--restricted", "--no-session-persistence"]),
  );
});

test("Claude Code doesn't inherit unrelated environment variables", async () => {
  vi.stubEnv("UNRELATED_TEST_VARIABLE", "unrelated");

  expect(await invokeClaude()).not.toHaveProperty("unrelated");
});

test("the working directory is removed after the Analysis", async () => {
  expect(await invokeClaude()).toHaveProperty("workspaceExists", false);
});

test("Claude Code writes temporary files where no other session can find them", async () => {
  const { cwd, temporary, temporaryFiles, temporaryExists } = await invokeClaude();

  expect(temporaryFiles).toEqual([]);
  expect(temporary).not.toBe(cwd);
  expect(temporary).not.toBe(tmpdir());
  expect(temporaryExists).toBe(false);
});

test("Claude Code's temporary directory leaves room for the sockets of its sandbox", async () => {
  const { temporary } = await invokeClaude();

  expect(temporary.length - tmpdir().length).toBeLessThan(50);
});

test("no other session can list the directories around Claude Code's own", async () => {
  expect(await invokeClaude()).toHaveProperty("around", ["300", "300"]);
});

test("the answer is validated like any Analysis and returned with the session's events", async () => {
  using claude = installClaude({ events: [answered(analysis)] });

  const { analysis: validated, trace, origin } = await analyze(input, analysts.claude);

  expect(validated).toEqual(analysis);
  expect(origin).toBe("Claude Code");
  expect(trace.draft.events).toEqual([answered(analysis)]);
  expect(trace.draft.prompt).toBe(claude.invocation().prompt);
});

test("explains how to resolve a missing executable", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "claude-analyst-"));
  vi.stubEnv("PATH", dir.path);

  await expect(analyze(input, analysts.claude)).rejects.toThrow(
    /^Install Claude Code to generate an analysis\.$/,
  );
});

test("a process that exits without reading its prompt reports its exit code", async () => {
  using claude = installClaude({ events: [], exitCode: 3, ignoresPrompt: true });
  const longPrompt = { ...input, brief: "x".repeat(4 * 1024 * 1024) };

  await expect(analyze(longPrompt, analysts.claude)).rejects.toThrow(
    /^Claude Code analysis failed \(exit 3\)$/,
  );
  expect(() => claude.invocation()).toThrow("ENOENT");
});

const unknown = analysisCiting("unknown", "Unverifiable.");

test.each([
  [
    "a failed process",
    { events: [answered(analysis)], exitCode: 2, diagnostic: "sensitive diagnostic" },
    /^Claude Code analysis failed \(exit 2\)$/,
  ],
  ["an unknown Record", { events: [answered(unknown)] }, /^Unknown Evidence reference: unknown$/],
  [
    "a refused turn",
    { events: [{ ...answered(analysis), is_error: true }] },
    /^Claude Code analysis failed \(invalid output\)$/,
  ],
  [
    "an answer outside the required form",
    { events: [{ type: "result", subtype: "success", is_error: false, result: "private" }] },
    /^Claude Code analysis failed \(invalid output\)$/,
  ],
  ["no events", { events: [] }, /^Claude Code analysis failed \(invalid output\)$/],
] as const)("fails without leaking diagnostics after %s", async (_case, reply, message) => {
  using claude = installClaude(reply);

  await expect(analyze(input, analysts.claude)).rejects.toThrow(message);
  expect(existsSync(claude.invocation().cwd)).toBe(false);
});
