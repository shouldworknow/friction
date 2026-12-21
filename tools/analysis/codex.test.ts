import { existsSync, mkdtempDisposableSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, assert, expect, test, vi } from "vite-plus/test";
import { run } from "./cli.ts";
import { harbor } from "./harbor.ts";

afterEach(() => vi.unstubAllEnvs());

const read = (file: string): unknown => JSON.parse(readFileSync(file, "utf8"));

const completed = { type: "turn.completed", usage: { output_tokens: 42 } };

function analysisCiting(id: string) {
  const claim = { statement: "A draft was requested.", evidence: [id] };
  return { findings: [{ title: "Scope", claims: [claim] }] };
}

type Reply = {
  result?: string;
  events?: string;
  exitCode?: number;
  diagnostic?: string;
  diagnosticBytes?: number;
};

// Exercise the real child process boundary while keeping model calls offline.
function installCodex(dir: string, reply: Reply = {}) {
  const response = {
    result: JSON.stringify({ findings: [] }),
    events: JSON.stringify(completed),
    exitCode: 0,
    ...reply,
  };
  writeFileSync(join(dir, "reply.json"), JSON.stringify(response));
  writeFileSync(
    join(dir, "codex"),
    `#!${process.execPath}
const fs = require("node:fs");
const args = process.argv.slice(2);
const read = name => JSON.parse(fs.readFileSync(name, "utf8"));
const reply = read(__dirname + "/reply.json");

fs.writeFileSync(__dirname + "/cwd", process.cwd());
fs.writeFileSync(__dirname + "/invocation.json", JSON.stringify({
  files: fs.readdirSync("."),
  args,
  prompt: fs.readFileSync(0, "utf8"),
  records: read("records.json"),
  schema: read(args[args.indexOf("--output-schema") + 1]),
  sandbox: args[args.indexOf("--sandbox") + 1],
  unrelated: process.env.UNRELATED_TEST_VARIABLE
}));

fs.writeFileSync(args[args.indexOf("--output-last-message") + 1], reply.result);
console.log(reply.events);
if (reply.diagnostic) process.stderr.write(reply.diagnostic);
if (reply.diagnosticBytes) process.stderr.write('x'.repeat(reply.diagnosticBytes));
process.exitCode = reply.exitCode;
`,
    { mode: 0o700 },
  );
  vi.stubEnv("PATH", dir);

  return {
    invocation() {
      const invocation = read(join(dir, "invocation.json"));
      assert(typeof invocation === "object" && invocation !== null && "prompt" in invocation);
      return invocation;
    },
    workspaceExists: () => existsSync(readFileSync(join(dir, "cwd"), "utf8")),
  };
}

test("Codex receives only the brief, Records and schema in a fresh read-only session", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "analyst-test-"));
  vi.stubEnv("UNRELATED_TEST_VARIABLE", "unrelated");
  const codex = installCodex(dir.path);

  await run(["--codex"], dir.path);

  const invocation = codex.invocation();
  expect(invocation).toMatchObject({
    files: ["analysis.schema.json", "records.json"],
    records: harbor.records,
    schema: { additionalProperties: false, required: ["findings"] },
  });
  expect(invocation).not.toHaveProperty("unrelated");
  expect(invocation).toHaveProperty(
    "args",
    expect.arrayContaining([
      "exec",
      "--ephemeral",
      "--ignore-user-config",
      "--json",
      "--output-schema",
    ]),
  );
  expect(invocation).toHaveProperty("args", expect.arrayContaining(["--sandbox"]));
  expect(invocation).toHaveProperty("sandbox", "read-only");
  expect(invocation).toHaveProperty("prompt", expect.stringContaining(harbor.goal));
  expect(invocation).toHaveProperty("prompt", expect.stringContaining(harbor.recordGuide));
  expect(invocation).toHaveProperty("prompt", expect.stringContaining("records.json"));
  expect(invocation).toHaveProperty("prompt", expect.not.stringContaining("R4.REF"));
  expect(codex.workspaceExists()).toBe(false);
});

test("a completed turn publishes the validated Findings, report and trace together", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "analyst-test-"));
  const analysis = analysisCiting("TASK");
  const command = {
    type: "item.completed",
    item: { type: "command_execution", command: "cat records.json" },
  };
  const events = [command, completed];
  const codex = installCodex(dir.path, {
    result: JSON.stringify(analysis),
    events: events.map((event) => JSON.stringify(event)).join("\n"),
  });

  const report = await run(["--codex"], dir.path);

  expect(read(join(dirname(report), "analysis.json"))).toEqual(analysis);
  expect(readFileSync(report, "utf8")).toContain("A draft was requested.");

  const invocation = codex.invocation();
  const trace = read(join(dirname(report), "trace.json"));
  expect(trace).toHaveProperty("prompt", invocation.prompt);
  expect(trace).toHaveProperty("elapsedMs", expect.any(Number));
  expect(trace).toHaveProperty("events", events);
});

test("explains how to resolve a missing executable", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "analyst-test-"));
  vi.stubEnv("PATH", dir.path);

  await expect(run(["--codex"], dir.path)).rejects.toThrow("Install Codex CLI");
});

const invalidOutput = /^Codex analysis failed \(invalid output\)$/;

test.each([
  [
    "a failed process",
    { exitCode: 2, diagnostic: "sensitive diagnostic" },
    /^Codex analysis failed \(exit 2\)$/,
  ],
  [
    "an unknown Record",
    { result: JSON.stringify(analysisCiting("unknown")) },
    /^Unknown Evidence reference: unknown$/,
  ],
  ["an incomplete turn", { events: '{"type":"turn.started"}' }, invalidOutput],
  ["a failed turn", { events: '{"type":"turn.failed"}' }, invalidOutput],
  ["a malformed event", { events: "private diagnostic" }, invalidOutput],
  ["a malformed result", { result: "private diagnostic" }, invalidOutput],
  [
    "oversized diagnostics",
    { diagnosticBytes: 16 * 1024 * 1024 + 1 },
    /^Codex analysis exceeded the output limit\.$/,
  ],
] as const)(
  "cleans up without publishing or leaking diagnostics after %s",
  async (_case, reply, message) => {
    using dir = mkdtempDisposableSync(join(tmpdir(), "analyst-test-"));
    const codex = installCodex(dir.path, reply);
    const reports = join(dir.path, "reports");

    await expect(run(["--codex"], reports)).rejects.toThrow(message);
    expect(codex.workspaceExists()).toBe(false);
    expect(existsSync(reports)).toBe(false);
  },
);
