import { existsSync } from "node:fs";
import { join } from "node:path";
import { Schema } from "effect";
import { expect, test } from "vite-plus/test";
import { claude } from "./claude.ts";
import { conditions, request } from "./investigator.ts";

const workspace = {
  url: "http://127.0.0.1:5555/mcp",
  authorization: "Bearer private",
  sourceIds: ["src_a"],
  skill: "Investigate carefully.",
  records: [
    { ref: "src_a.R1", kind: "request", position: 1, sourceId: "src_a", content: "Find it." },
  ],
} as const;

function option(args: string[], name: string) {
  const index = args.indexOf(name);
  return index === -1 ? undefined : args[index + 1];
}

test("each condition gets only its own tools and no credential in the command", () => {
  const calls = conditions.map((condition) =>
    request(claude, condition, "How?", workspace, "/tmp/evidence"),
  );

  expect(calls.map((c) => option(c.args, "--tools"))).toEqual(["", "Bash,Read,Grep,Glob", "", ""]);
  expect(calls.map((c) => option(c.args, "--allowed-tools"))).toEqual([
    undefined,
    "Bash",
    "mcp__friction__list_sources,mcp__friction__read_records",
    "mcp__friction__list_sources,mcp__friction__read_records",
  ]);
  expect(calls.map((c) => option(c.args, "--mcp-config")?.includes(workspace.url))).toEqual([
    undefined,
    undefined,
    true,
    true,
  ]);
  for (const { args, prompt } of calls) {
    expect(args).toEqual(expect.arrayContaining(["--restricted", "--strict-mcp-config"]));
    expect(option(args, "--permission-prompts")).toBe("none");
    expect(prompt + args.join(" ")).not.toContain("private");
  }
});

test("only the files condition gets a shell, sandboxed to read the evidence and nothing else", () => {
  const settings = conditions.map((condition) =>
    option(request(claude, condition, "How?", workspace, "/tmp/evidence").args, "--settings"),
  );

  expect(settings.map((value) => value !== undefined)).toEqual([false, true, false, false]);
  const { sandbox } = Schema.decodeUnknownSync(
    Schema.fromJsonString(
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
    ),
  )(settings[1]);
  expect(sandbox).toMatchObject({
    enabled: true,
    failIfUnavailable: true,
    allowUnsandboxedCommands: false,
  });
  expect(sandbox.filesystem.denyWrite).toEqual(["/tmp/evidence"]);
  // The repository holds the reviewer expectations for every case.
  expect(import.meta.dirname.startsWith(sandbox.filesystem.denyRead[0])).toBe(true);
  expect(existsSync(join(sandbox.filesystem.denyRead[0], "evals/investigation/cases.ts"))).toBe(
    true,
  );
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
