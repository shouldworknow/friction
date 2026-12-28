import {
  existsSync,
  mkdtempDisposableSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { once } from "node:events";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AnalystTimedOut } from "@friction/analysis/core";
import { Schema } from "effect";
import { afterEach, beforeAll, expect, test, vi } from "vite-plus/test";
import { analyzeSources, planAnalysis } from "./analyst.ts";
import { cases } from "./cases/cases.ts";
import { claude } from "./investigators/claude.ts";
import { codex } from "./investigators/codex.ts";
import { openWorkspace } from "./workspace.ts";

afterEach(() => vi.unstubAllEnvs());

const Given = Schema.fromJsonString(Schema.Record(Schema.String, Schema.Unknown));

const [example] = cases.filter(({ id }) => id === "confidently-wrong");
if (!example) throw new Error("Missing case.");
const { question, transcripts } = example;

// The local server starts the analyst from the PATH it was started with. One server serves every
// test, so its PATH holds a directory in which each test puts its own stand-in.
const bin = mkdtempDisposableSync(join(tmpdir(), "analyst-bin-"));
let workspace: Awaited<ReturnType<typeof openWorkspace>>;

beforeAll(async () => {
  vi.stubEnv("PATH", bin.path);
  workspace = await openWorkspace(transcripts);

  return async () => {
    await workspace[Symbol.asyncDispose]();
    bin.remove();
  };
}, 90_000);

// Friction asks a Codex analyst for its version first, and refuses one too old to confine.
const reportVersion = 'if [ "$1" = "--version" ]; then echo "codex-cli 0.180.0"; exit 0; fi';

/** Makes the analyst a script. $D is a directory of its own, where it can leave what it was given. */
function installAnalyst(command: "codex" | "claude", script: string) {
  const left = mkdtempSync(join(bin.path, "left-"));
  for (const other of ["codex", "claude"]) rmSync(join(bin.path, other), { force: true });
  const lines = ["#!/bin/sh", reportVersion, `D="${left}"`, script, ""];
  writeFileSync(join(bin.path, command), lines.join("\n"), { mode: 0o700 });
  return {
    left: (name: string) => readFileSync(join(left, name), "utf8"),
    has: (name: string) => existsSync(join(left, name)),
  };
}

/** A server that gives each request the next of these replies. */
async function answeringInTurn(replies: { status: number; body: object }[]) {
  const server = createServer((_, response) => {
    const reply = replies.shift();
    response.writeHead(reply?.status ?? 500).end(JSON.stringify(reply?.body));
  });
  await once(server.listen(0, "127.0.0.1"), "listening");
  const { port } = Schema.decodeUnknownSync(Schema.Struct({ port: Schema.Int }))(server.address());
  return {
    url: `http://127.0.0.1:${port}/api/analyses`,
    [Symbol.asyncDispose]: async () => {
      await once(server.close(), "close");
    },
  };
}

const within = (milliseconds: number) => AbortSignal.timeout(milliseconds);

const codexAnswering = (findings: object[], first = ":") =>
  [
    first,
    "/bin/cat > /dev/null",
    `echo '${JSON.stringify({ findings })}' > analysis.json`,
    `echo '{"type":"turn.completed"}'`,
  ].join("\n");

const otherParts = {
  summary: "One sentence for a list.",
  exceptions: [],
  whyItMatters: "Someone might miss it.",
  whatMightHelp: null,
};

test("the answer lists each Finding with its Claims and the complete refs they cite", async () => {
  const [first, second] = workspace.records.map(({ ref }) => ref);
  const overstated = {
    ...otherParts,
    title: "The report overstates the result",
    whatHappened: [
      { statement: "The receipt shows 23 assignments.", evidence: [first, second, first] },
      { statement: "One approval was pending.", evidence: [second] },
    ],
    exceptions: [{ statement: "The receipt was complete.", evidence: [second] }],
    whatMightHelp: "Count what is pending.",
  };
  const retry = { statement: "No retry.", evidence: [first] };
  const other = { ...otherParts, title: "Nothing else", whatHappened: [retry] };
  installAnalyst("codex", codexAnswering([overstated, other]));

  const trial = await analyzeSources(codex, question, workspace, within(30_000));

  expect(trial).toMatchObject({
    condition: "analyze",
    answer: [
      "1. The report overstates the result",
      "One sentence for a list.",
      "The receipt shows 23 assignments.",
      `Records: ${first}, ${second}`,
      "One approval was pending.",
      `Records: ${second}`,
      "Exceptions",
      "The receipt was complete.",
      `Records: ${second}`,
      "Why it matters (interpretation): Someone might miss it.",
      "What might help (suggestion): Count what is pending.",
      "",
      "2. Nothing else",
      "One sentence for a list.",
      "No retry.",
      `Records: ${first}`,
      "Why it matters (interpretation): Someone might miss it.",
    ].join("\n"),
  });
});

test("the analyst is asked the developer's question about every Record of the Sources", async () => {
  const keep = '/bin/cp records.json "$D/records.json"\n/bin/cat > "$D/prompt"';
  const analyst = installAnalyst("codex", codexAnswering([], keep));

  const trial = await analyzeSources(codex, question, workspace, within(30_000));

  expect(analyst.left("prompt")).toContain(`Investigation Goal: ${question}`);
  const given = Schema.decodeUnknownSync(Given)(analyst.left("records.json"));
  expect(Object.keys(given).toSorted()).toEqual(workspace.records.map(({ ref }) => ref).toSorted());
  expect(trial).toMatchObject({
    sent: { analyst: "codex", question, sources: workspace.sourceIds },
    examined: { sources: workspace.sourceIds.length, records: workspace.records.length },
  });
});

test("an Analysis without Findings is an answer that says so", async () => {
  installAnalyst("codex", codexAnswering([]));

  const trial = await analyzeSources(codex, question, workspace, within(30_000));

  expect(trial).toMatchObject({ answer: "Found nothing worth bringing to your attention." });
});

test("the analyst is the product of the run's investigator", async () => {
  const result = { type: "result", subtype: "success", is_error: false };
  const output = JSON.stringify({ ...result, structured_output: { findings: [] } });
  installAnalyst("claude", `/bin/cat > /dev/null\necho '${output}'`);

  const trial = await analyzeSources(claude, question, workspace, within(30_000));

  expect(trial).toMatchObject({ condition: "analyze", sent: { analyst: "claude" } });
});

test("the analyst signs in from the same profile as the investigator", async () => {
  const analyst = installAnalyst("codex", codexAnswering([], 'echo "$CODEX_HOME" > "$D/home"'));
  vi.stubEnv("CODEX_HOME", "/profile/of/the/run");

  await analyzeSources(codex, question, workspace, within(30_000));

  expect(analyst.left("home").trim()).toBe("/profile/of/the/run");
});

const waiting = `trap ': > "$D/stopped"; exit 0' TERM\n: > "$D/started"\nwhile :; do /bin/sleep 0.05; done`;

test("an Analysis that runs past the trial's limit is a timeout", async () => {
  installAnalyst("codex", waiting);

  const trial = await analyzeSources(codex, question, workspace, within(300));

  expect(trial).toMatchObject({ condition: "analyze", timedOut: true });
  expect(trial.elapsedMs).toBeGreaterThanOrEqual(300);
});

// The limit is reached here once the analyst runs, however long the server took to start it.
test("reaching the limit stops the analyst", async () => {
  const analyst = installAnalyst("codex", waiting);
  const limit = new AbortController();

  const trial = analyzeSources(codex, question, workspace, limit.signal);
  await vi.waitFor(() => expect(analyst.has("started")).toBe(true), 20_000);
  limit.abort();

  expect(await trial).toMatchObject({ condition: "analyze", timedOut: true });
  await vi.waitFor(() => expect(analyst.has("stopped")).toBe(true), 20_000);
}, 60_000);

// The server hears that a trial gave up only after the trial did, and then saves how it ended.
test("a trial waits for the one before it to end", async () => {
  const underWay = { status: 409, body: { failure: { _tag: "AnotherUnderWay" } } };
  const { sourceIds, records } = workspace;
  const investigation = { sources: sourceIds, records: records.length, findings: [] };
  const replies = [underWay, underWay, { status: 200, body: { investigation } }];
  await using server = await answeringInTurn(replies);
  const analyses = { ...workspace.analyses, url: server.url };

  const trial = await analyzeSources(codex, question, { ...workspace, analyses }, within(30_000));

  expect(trial).toMatchObject({ answer: "Found nothing worth bringing to your attention." });
  expect(replies).toEqual([]);
});

// The server gives a session six minutes, so it stands in for one that reached them.
test("an analyst stopped at the command's own session limit is a timeout too", async () => {
  const failure = Schema.encodeSync(AnalystTimedOut)(new AnalystTimedOut({ analyst: "codex" }));
  await using server = await answeringInTurn([{ status: 502, body: { failure } }]);
  const analyses = { ...workspace.analyses, url: server.url };

  const trial = await analyzeSources(codex, question, { ...workspace, analyses }, within(30_000));

  expect(trial).toMatchObject({ condition: "analyze", timedOut: true });
});

test("an analyst that something else killed is a failure, not a timeout", async () => {
  installAnalyst("codex", "kill -9 $$");

  await expect(analyzeSources(codex, question, workspace, within(30_000))).rejects.toThrow(
    "The Analysis failed (AnalystStopped).",
  );
});

test("an analyst that fails within the limit is not a timeout", async () => {
  installAnalyst("codex", "exit 3");

  await expect(analyzeSources(codex, question, workspace, within(30_000))).rejects.toThrow(
    "The Analysis failed (AnalystFailed).",
  );
});

test("an Analysis that cites a Record outside the Sources is a failure, not an answer", async () => {
  const unknown = { statement: "Unverifiable.", evidence: ["src_unknown.R1"] };
  installAnalyst(
    "codex",
    codexAnswering([{ ...otherParts, title: "Scope", whatHappened: [unknown] }]),
  );

  await expect(analyzeSources(codex, question, workspace, within(30_000))).rejects.toThrow(
    "The Analysis failed (AnalysisRejected).",
  );
});

test("planning an Analysis starts no analyst and counts what it would examine", async () => {
  installAnalyst("codex", "exit 3");

  expect(await planAnalysis(workspace)).toEqual({
    sources: workspace.sourceIds.length,
    records: workspace.records.length,
  });
});
