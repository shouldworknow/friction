import { existsSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { assert, vi } from "vite-plus/test";

export const completed = { type: "turn.completed", usage: { output_tokens: 42 } };

export { answered, installClaude } from "./testing/fake-claude.ts";

type Reply = {
  neverVerifies?: boolean;
  // Whether it is gone once it has drafted, as while an update replaces it.
  goneOnceDrafted?: boolean;
  // A file it waits for before it answers.
  waitsFor?: string;
  // What the stand-in says it is. Friction refuses a Codex CLI that could ignore hidden paths.
  version?: string;
  result?: string;
  // What the session that checks a draft answers. It repeats the draft unless given.
  verified?: string;
  events?: string;
  exitCode?: number;
  diagnostic?: string;
  diagnosticBytes?: number;
};

// An Analysis takes two sessions: one drafts it and one checks the draft.
function lastSession(invocations: unknown[], verifying: boolean) {
  const found = invocations.findLast(
    (invocation): invocation is { prompt: string } =>
      typeof invocation === "object" &&
      invocation !== null &&
      "prompt" in invocation &&
      "draft" in invocation === verifying,
  );
  assert.isDefined(found);
  return found;
}

// Answers as Codex would, and records how it was started.
const standIn = `#!/usr/bin/env node
const fs = require("node:fs");
const args = process.argv.slice(2);
const read = name => JSON.parse(fs.readFileSync(name, "utf8"));
const reply = read(__dirname + "/reply.json");
if (args[0] === "--version") {
  console.log(reply.version);
  process.exit(0);
}
const verifying = fs.existsSync("draft.json");
if (verifying && reply.neverVerifies) for (;;) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
while (reply.waitsFor && !fs.existsSync(reply.waitsFor)) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);

fs.writeFileSync(__dirname + "/cwd", process.cwd());
fs.appendFileSync(__dirname + "/invocations.jsonl", JSON.stringify({
  files: fs.readdirSync("."),
  args,
  prompt: fs.readFileSync(0, "utf8"),
  records: read("records.json"),
  draft: verifying ? read("draft.json") : undefined,
  schema: read(args[args.indexOf("--output-schema") + 1]),
  unrelated: process.env.UNRELATED_TEST_VARIABLE,
  home: process.env.CODEX_HOME,
  temporary: process.env.TMPDIR,
  temporaryFiles: fs.readdirSync(process.env.TMPDIR),
  around: ["..", process.env.TMPDIR + "/.."].map(path => (fs.statSync(path).mode & 0o777).toString(8))
}) + "\\n");

fs.writeFileSync(
  args[args.indexOf("--output-last-message") + 1],
  verifying && reply.verified ? reply.verified : reply.result,
);
console.log(reply.events);
if (reply.goneOnceDrafted) fs.unlinkSync(__filename);
if (reply.diagnostic) process.stderr.write(reply.diagnostic);
if (reply.diagnosticBytes) process.stderr.write('x'.repeat(reply.diagnosticBytes));
process.exitCode = reply.exitCode;
`;

// Exercise the real child process boundary while keeping model calls offline.
export function installCodex(dir: string, reply: Reply = {}) {
  const response = {
    version: "codex-cli 0.180.0",
    result: JSON.stringify({ findings: [] }),
    events: JSON.stringify(completed),
    exitCode: 0,
    ...reply,
  };
  // A checkout-local Node path can contain spaces, which break a direct shebang.
  const node = join(dir, "node");
  if (!existsSync(node)) symlinkSync(process.execPath, node);

  writeFileSync(join(dir, "reply.json"), JSON.stringify(response));
  writeFileSync(join(dir, "codex"), standIn, { mode: 0o700 });
  vi.stubEnv("PATH", dir);

  function invocations() {
    const path = join(dir, "invocations.jsonl");
    if (!existsSync(path)) return [];
    return readFileSync(path, "utf8")
      .trimEnd()
      .split("\n")
      .map((line): unknown => JSON.parse(line));
  }

  return {
    invocations,
    invocation: () => lastSession(invocations(), false),
    verification: () => lastSession(invocations(), true),
    workspaceExists: () => existsSync(readFileSync(join(dir, "cwd"), "utf8")),
  };
}

const invalidOutput = /^Codex analysis failed \(invalid output\)$/;

/** The paths a Codex session was started unable to read. */
export function hiddenFromCodex(args: readonly string[]) {
  const profile = args.find((arg) => arg.startsWith("permissions.friction_analyst=")) ?? "";
  return [...profile.matchAll(/("(?:[^"\\]|\\.)*")="deny"/g)].map(([, path]): unknown =>
    JSON.parse(path ?? '""'),
  );
}

export function analysisCiting(id: string, statement: string) {
  const finding = {
    title: "Scope",
    summary: "One session saved a note.",
    whatHappened: [{ statement, evidence: [id] }],
    exceptions: [],
    whyItMatters: "Someone relies on it.",
    whatMightHelp: null,
  };
  return { findings: [finding] };
}

export const failedTurns = [
  [
    "a failed process",
    { exitCode: 2, diagnostic: "sensitive diagnostic" },
    /^Codex analysis failed \(exit 2\)$/,
  ],
  [
    "an unknown Record",
    { result: JSON.stringify(analysisCiting("unknown", "Unverifiable claim.")) },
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
] as const;
