import { existsSync } from "node:fs";
import { join } from "node:path";
import { Schema } from "effect";
import { expect, test } from "vite-plus/test";
import { claude } from "./claude.ts";
import { inspections, type Inspection } from "../conditions.ts";

const workspace = {
  url: "http://127.0.0.1:5555/mcp",
  token: "private",
  sourceIds: ["src_a"],
  skill: "Investigate carefully.",
  analyses: { url: "http://127.0.0.1:5555/api/analyses", authorization: "secret", workspace: "W" },
  records: [
    { ref: "src_a.R1", kind: "request", position: 1, sourceId: "src_a", content: "Find it." },
  ],
} as const;

const evidenceDir = "/tmp/evidence";

function option(condition: Inspection, name: string) {
  const args = claude.arguments(condition, workspace, evidenceDir);
  const index = args.indexOf(name);
  return index === -1 ? undefined : args[index + 1];
}

test("only the files condition gets built-in tools", () => {
  expect(inspections.map((condition) => option(condition, "--tools"))).toEqual([
    "",
    "Bash,Read,Grep,Glob",
    "",
    "",
  ]);
});

test.each(["mcp", "skill"] as const)(
  "the %s condition can only read from Friction",
  (condition) => {
    expect(option(condition, "--mcp-config")).toContain(workspace.url);
    expect(option(condition, "--allowed-tools")).toBe(
      "mcp__friction__list_sources,mcp__friction__read_records",
    );
  },
);

test.each(["transcript", "files"] as const)(
  "the %s condition has no connection to Friction",
  (condition) => {
    expect(claude.arguments(condition, workspace, evidenceDir).join(" ")).not.toContain("mcp__");
    expect(option(condition, "--mcp-config")).toBeUndefined();
  },
);

test("the transcript condition has no allowed tools", () => {
  expect(option("transcript", "--allowed-tools")).toBeUndefined();
});

const Settings = Schema.fromJsonString(
  Schema.Struct({
    sandbox: Schema.Struct({
      enabled: Schema.Boolean,
      failIfUnavailable: Schema.Boolean,
      allowUnsandboxedCommands: Schema.Boolean,
      filesystem: Schema.Struct({
        denyRead: Schema.Tuple([Schema.String]),
        denyWrite: Schema.Array(Schema.String),
      }),
    }),
  }),
);
const filesSandbox = () =>
  Schema.decodeUnknownSync(Settings)(option("files", "--settings")).sandbox;

test("the files condition runs any command, but only inside a working sandbox", () => {
  expect(option("files", "--allowed-tools")).toBe("Bash");
  expect(filesSandbox()).toMatchObject({
    enabled: true,
    failIfUnavailable: true,
    allowUnsandboxedCommands: false,
  });
});

test("the shell can't change the evidence", () => {
  expect(filesSandbox().filesystem.denyWrite).toEqual([evidenceDir]);
});

test("the shell can't read the repository, which holds the reviewer expectations", () => {
  const [hidden] = filesSandbox().filesystem.denyRead;

  expect(import.meta.dirname.startsWith(hidden)).toBe(true);
  expect(existsSync(join(hidden, "evals/investigation/cases/cases.ts"))).toBe(true);
});

test.each(["transcript", "mcp", "skill"] as const)(
  "the %s condition needs no sandbox",
  (condition) => {
    expect(option(condition, "--settings")).toBeUndefined();
  },
);

test("Claude Code reads the credential from its environment", () => {
  expect(option("mcp", "--mcp-config")).toContain("Bearer ${FRICTION_EVAL_TOKEN}");
});

test.each(inspections)("the %s condition keeps the credential out of the command", (condition) => {
  expect(claude.arguments(condition, workspace, evidenceDir).join(" ")).not.toContain(
    workspace.token,
  );
});

test.each(inspections)("the %s condition ignores the developer's own setup", (condition) => {
  expect(claude.arguments(condition, workspace, evidenceDir)).toEqual(
    expect.arrayContaining(["--restricted", "--strict-mcp-config", "--disable-slash-commands"]),
  );
});

test.each(inspections)("the %s condition denies what would need permission", (condition) => {
  expect(option(condition, "--permission-prompts")).toBe("none");
});

const use = (id: string, name: string, input: object) => ({
  type: "assistant",
  message: { content: [{ type: "tool_use", id, name, input }] },
});
const result = (id: string, failed = false) => ({
  type: "user",
  message: {
    content: [{ type: "tool_result", tool_use_id: id, is_error: failed, content: "private" }],
  },
});
const finished = {
  type: "result",
  subtype: "success",
  is_error: false,
  result: "One lookup.",
  usage: {
    input_tokens: 4,
    cache_creation_input_tokens: 10,
    cache_read_input_tokens: 100,
    output_tokens: 5,
  },
};
const stream = (...events: object[]) => events.map((event) => JSON.stringify(event)).join("\n");

test("a trial keeps the final answer and counts cached tokens as input", () => {
  const progress = {
    type: "assistant",
    message: { content: [{ type: "text", text: "Checking now." }] },
  };

  expect(claude.readTrial(stream({ type: "system" }, progress, finished), "transcript")).toEqual({
    answer: "One lookup.",
    usage: { input_tokens: 114, cached_input_tokens: 100, output_tokens: 5 },
    calls: [],
  });
});

test.each([
  ["no output", ""],
  ["a stream that stops before the result", stream(use("a", "Bash", { command: "ls" }))],
  ["a failed run", stream({ ...finished, subtype: "error_max_turns", is_error: true })],
  ["an empty answer", stream({ ...finished, result: " " })],
])("%s cannot produce a trial", (_, stdout) => {
  expect(() => claude.readTrial(stdout, "files")).toThrow(Error);
});

test("a files trial records commands and searches without their output", () => {
  const stdout = stream(
    use("a", "Bash", { command: "rg blocked", description: "Search" }),
    result("a"),
    use("b", "Grep", { pattern: "blocked" }),
    result("b"),
    finished,
  );

  expect(claude.readTrial(stdout, "files").calls).toEqual([
    { tool: "shell", arguments: { command: "rg blocked" }, status: "completed" },
    { tool: "grep", arguments: { pattern: "blocked" }, status: "completed" },
  ]);
});

test("an MCP trial records Friction calls under their own names", () => {
  const stdout = stream(
    use("a", "mcp__friction__read_records", { refs: ["src_a.R1"] }),
    result("a"),
    finished,
  );

  expect(claude.readTrial(stdout, "skill").calls).toEqual([
    { tool: "read_records", arguments: { refs: ["src_a.R1"] }, status: "completed" },
  ]);
});

test("a denied or failed call counts as failed", () => {
  const stdout = stream(use("a", "Bash", { command: "touch x" }), result("a", true), finished);

  expect(claude.readTrial(stdout, "files").calls).toEqual([
    { tool: "shell", arguments: { command: "touch x" }, status: "failed" },
  ]);
});

test.each([
  ["transcript", "Read", { file_path: "src_a.jsonl" }],
  ["mcp", "Bash", { command: "ls" }],
  ["files", "mcp__friction__read_records", {}],
  ["files", "WebFetch", { url: "https://example.com" }],
  ["mcp", "mcp__other__read_records", {}],
] as const)("a %s trial rejects %s", (condition, name, input) => {
  const stdout = stream(use("a", name, input), result("a"), finished);

  expect(() => claude.readTrial(stdout, condition)).toThrow(/tool/);
});

test("a call without a result is not counted", () => {
  const stdout = stream(use("a", "Bash", { command: "ls" }), finished);

  expect(claude.readTrial(stdout, "files").calls).toEqual([]);
});
