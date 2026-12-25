import { mkdtempDisposableSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Schema } from "effect";
import { afterEach, expect, test, vi } from "vite-plus/test";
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

/**
 * Puts a stand-in analyst on the PATH that the local server starts. The server keeps the PATH it
 * was started with, so install the analyst before opening the Workspace. $D is where it can leave
 * what it was given.
 */
function installAnalyst(command: "codex" | "claude", script: string) {
  const bin = mkdtempDisposableSync(join(tmpdir(), "analyst-bin-"));
  const run = (lines: string) =>
    writeFileSync(join(bin.path, command), `#!/bin/sh\nD="\${0%/*}"\n${lines}\n`, { mode: 0o700 });
  run(script);
  vi.stubEnv("PATH", bin.path);
  return {
    run,
    left: (name: string) => readFileSync(join(bin.path, name), "utf8"),
    [Symbol.dispose]: () => bin.remove(),
  };
}

const codexAnswering = (findings: object[], first = ":") =>
  [
    first,
    "/bin/cat > /dev/null",
    `echo '${JSON.stringify({ findings })}' > analysis.json`,
    `echo '{"type":"turn.completed"}'`,
  ].join("\n");

test("the answer lists each Finding with its Claims and the complete refs they cite", async () => {
  using analyst = installAnalyst("codex", "exit 3");
  await using workspace = await openWorkspace(transcripts);
  const [first, second] = workspace.records.map(({ ref }) => ref);
  const overstated = {
    title: "The report overstates the result",
    claims: [
      { statement: "The receipt shows 23 assignments.", evidence: [first, second, first] },
      { statement: "One approval was pending.", evidence: [second] },
    ],
  };
  const other = { title: "Nothing else", claims: [{ statement: "No retry.", evidence: [first] }] };
  analyst.run(codexAnswering([overstated, other]));

  const trial = await analyzeSources(codex, question, workspace, 30_000);

  expect(trial).toMatchObject({
    condition: "analyze",
    answer: [
      "1. The report overstates the result",
      "The receipt shows 23 assignments.",
      `Records: ${first}, ${second}`,
      "One approval was pending.",
      `Records: ${second}`,
      "",
      "2. Nothing else",
      "No retry.",
      `Records: ${first}`,
    ].join("\n"),
  });
});

test("the analyst is asked the developer's question about every Record of the Sources", async () => {
  const keep = '/bin/cp records.json "$D/records.json"\n/bin/cat > "$D/prompt"';
  using analyst = installAnalyst("codex", codexAnswering([], keep));
  await using workspace = await openWorkspace(transcripts);

  const trial = await analyzeSources(codex, question, workspace, 30_000);

  expect(analyst.left("prompt")).toContain(`Investigation Goal: ${question}`);
  const given = Schema.decodeUnknownSync(Given)(analyst.left("records.json"));
  expect(Object.keys(given).toSorted()).toEqual(workspace.records.map(({ ref }) => ref).toSorted());
  expect(trial).toMatchObject({
    sent: { analyst: "codex", question, sources: workspace.sourceIds },
    examined: { sources: workspace.sourceIds.length, records: workspace.records.length },
  });
});

test("an Analysis without Findings is an answer that says so", async () => {
  using _ = installAnalyst("codex", codexAnswering([]));
  await using workspace = await openWorkspace(transcripts);

  const trial = await analyzeSources(codex, question, workspace, 30_000);

  expect(trial).toMatchObject({ answer: "Found nothing worth bringing to your attention." });
});

test("the analyst is the product of the run's investigator", async () => {
  const result = { type: "result", subtype: "success", is_error: false };
  const output = JSON.stringify({ ...result, structured_output: { findings: [] } });
  using _ = installAnalyst("claude", `/bin/cat > /dev/null\necho '${output}'`);
  await using workspace = await openWorkspace(transcripts);

  const trial = await analyzeSources(claude, question, workspace, 30_000);

  expect(trial).toMatchObject({ condition: "analyze", sent: { analyst: "claude" } });
});

test("the analyst signs in from the same profile as the investigator", async () => {
  using analyst = installAnalyst("codex", codexAnswering([], 'echo "$CODEX_HOME" > "$D/home"'));
  await using workspace = await openWorkspace(transcripts);
  vi.stubEnv("CODEX_HOME", "/profile/of/the/run");

  await analyzeSources(codex, question, workspace, 30_000);

  expect(analyst.left("home").trim()).toBe("/profile/of/the/run");
});

test("an Analysis that runs past the trial's limit times out and stops its analyst", async () => {
  const waiting = `trap ': > "$D/stopped"; exit 0' TERM\n: > "$D/started"\nwhile :; do /bin/sleep 0.05; done`;
  using analyst = installAnalyst("codex", waiting);
  await using workspace = await openWorkspace(transcripts);

  const trial = await analyzeSources(codex, question, workspace, 1500);

  expect(trial).toMatchObject({ condition: "analyze", timedOut: true });
  expect(trial.elapsedMs).toBeGreaterThanOrEqual(1500);
  expect(analyst.left("started")).toBe("");
  await vi.waitFor(() => expect(analyst.left("stopped")).toBe(""), 5000);
});

// A session that is stopped at the command's own limit ends the same way as one that is killed.
test("an analyst stopped at the command's own session limit is a timeout too", async () => {
  using _ = installAnalyst("codex", "kill -9 $$");
  await using workspace = await openWorkspace(transcripts);

  const trial = await analyzeSources(codex, question, workspace, 30_000);

  expect(trial).toMatchObject({ condition: "analyze", timedOut: true });
});

test("an analyst that fails within the limit is not a timeout", async () => {
  using _ = installAnalyst("codex", "exit 3");
  await using workspace = await openWorkspace(transcripts);

  await expect(analyzeSources(codex, question, workspace, 30_000)).rejects.toThrow(
    "The Analysis failed (AnalystFailed).",
  );
});

test("an Analysis that cites a Record outside the Sources is a failure, not an answer", async () => {
  const unknown = { statement: "Unverifiable.", evidence: ["src_unknown.R1"] };
  using _ = installAnalyst("codex", codexAnswering([{ title: "Scope", claims: [unknown] }]));
  await using workspace = await openWorkspace(transcripts);

  await expect(analyzeSources(codex, question, workspace, 30_000)).rejects.toThrow(
    "The Analysis failed (AnalysisRejected).",
  );
});

test("planning an Analysis starts no analyst and counts what it would examine", async () => {
  using _ = installAnalyst("codex", "exit 3");
  await using workspace = await openWorkspace(transcripts);

  expect(await planAnalysis(workspace)).toEqual({
    sources: workspace.sourceIds.length,
    records: workspace.records.length,
  });
});
