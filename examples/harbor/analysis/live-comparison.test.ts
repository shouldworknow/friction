import {
  copyFileSync,
  existsSync,
  linkSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { Schema } from "effect";
import { afterEach, assert, expect, onTestFinished, test, vi } from "vite-plus/test";
import { installCodex } from "@friction/analysis/testing";
import { actor, calls, create, stop } from "../execution/testing.ts";
import { complete, loadCompleted } from "../execution/records.ts";
import { collect } from "../execution/run.ts";
import { run } from "./cli.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const draftClaim = {
  statement: "Only the second actor saved a draft.",
  evidence: ["B.R1.AFTER", "C.R1.AFTER"],
};
const result = { assessment: [draftClaim], recommendation: null, findings: [] };

type Investigations = Awaited<ReturnType<typeof collectInvestigations>>;

async function collectInvestigations() {
  const dir = mkdtempSync(join(tmpdir(), "compare-"));
  onTestFinished(() => rmSync(dir, { recursive: true }));
  const baseline = join(dir, "baseline");
  const after = join(dir, "after");
  mkdirSync(baseline);
  mkdirSync(after);

  const actorRequests = actor(
    stop("No plan"),
    stop("Unclear"),
    calls(create),
    stop("Saved"),
    stop("Easy"),
  );
  await collect(baseline);
  await collect(after);
  vi.stubEnv("FRICTION_ANTHROPIC_API_KEY", undefined);

  return { dir, baseline, after, actorRequests };
}

function replaceRecords(dir: string, changes: Record<string, Schema.Json | undefined>) {
  const { count, records } = loadCompleted(dir);
  writeFileSync(join(dir, "records.json"), JSON.stringify({ ...records, ...changes }));
  complete(dir, count);
}

function compareArgs({ baseline, after }: Pick<Investigations, "baseline" | "after">) {
  return [
    "compare",
    "--codex",
    "--baseline",
    baseline,
    "--after",
    after,
    "--change",
    "Clarify <create>",
  ];
}

async function compare(investigations: Investigations, analysis: object, ...context: string[]) {
  const { dir } = investigations;
  const codex = installCodex(dir, { result: JSON.stringify(analysis) });

  const report = await run([...compareArgs(investigations), ...context], dir);

  function readJson(file: string): unknown {
    return JSON.parse(readFileSync(join(dirname(report), file), "utf8"));
  }
  return { codex, prompt: codex.invocation().prompt, html: readFileSync(report, "utf8"), readJson };
}

function section(html: string, start: string, end: string) {
  const contents = html.split(start)[1]?.split(end)[0];
  assert.isDefined(contents, start);
  return contents;
}

test("both Investigations go to Codex once, without repeating any Runs", async () => {
  const investigations = await collectInvestigations();

  const { codex } = await compare(investigations, result);

  expect(codex.invocations()).toHaveLength(1);
  expect(investigations.actorRequests).toHaveLength(5);
});

test("the analyst receives Records whose IDs and links name their Investigation", async () => {
  const { codex } = await compare(await collectInvestigations(), result);

  expect(codex.invocation()).toMatchObject({
    records: {
      "B.R1.PLAN": "No plan",
      "C.R1.PLAN": "Saved",
      "C.R1.TURN1": { request: "C.R1.REQUEST1" },
    },
  });
});

test("the analyst must return at least one assessment Claim", async () => {
  const { codex } = await compare(await collectInvestigations(), result);

  expect(codex.invocation()).toMatchObject({
    schema: {
      required: ["assessment", "recommendation", "findings"],
      properties: { assessment: { type: "array", minItems: 1 } },
    },
  });
});

test("the prompt gives the Change and says that Runs are not paired", async () => {
  const { prompt } = await compare(await collectInvestigations(), result);

  expect(prompt).toContain("Clarify <create>");
  expect(prompt).toContain("not paired");
});

test("the analyst learns that Actions in one turn precede all of their results", async () => {
  const { prompt } = await compare(await collectInvestigations(), result);

  expect(prompt).toContain("chosen before any of their STEP results arrived");
});

test("the analyst learns when no starting condition differs", async () => {
  const { prompt } = await compare(await collectInvestigations(), result);

  expect(prompt).toContain("No differences detected");
});

test("the Analysis is saved as returned", async () => {
  const claim = { statement: "The actor proposed a draft.", evidence: ["C.R1.TURN1"] };
  const analysis = { ...result, findings: [{ title: "Draft creation", claims: [claim] }] };

  const { readJson } = await compare(await collectInvestigations(), analysis);

  expect(readJson("analysis.json")).toEqual(analysis);
});

test("the report is titled as a Comparison of the Runs from both Investigations", async () => {
  const { html } = await compare(await collectInvestigations(), result);

  expect(html).toContain("<h1>Comparing cycle planning in Harbor</h1>");
  expect(html).toContain("<small>Friction · 2 Runs · Codex CLI</small>");
});

test("the report shows what each Run saved", async () => {
  const { html } = await compare(await collectInvestigations(), result);

  expect(section(html, "Baseline · 1 Run", "After the Change")).toContain("No draft saved");
  expect(section(html, "After the Change · 1 Run", "</section>")).toContain("cycle-14");
});

test("each assessment Claim shows its own Evidence", async () => {
  const handoffs = { statement: "Handoffs differed.", evidence: ["B.R1.PLAN", "C.R1.PLAN"] };
  const analysis = { ...result, assessment: [draftClaim, handoffs] };

  const { html } = await compare(await collectInvestigations(), analysis);

  const assessment = section(html, "<h2>Assessment</h2>", "</article>");
  const [drafts, afterDrafts] = assessment.split(handoffs.statement);
  expect(drafts).toContain(draftClaim.statement);
  expect(drafts).toContain("B.R1.AFTER");
  expect(drafts).not.toContain("C.R1.PLAN");
  expect(afterDrafts).toContain("C.R1.PLAN");
});

test("a Finding appears with its Evidence", async () => {
  const claim = { statement: "The actor proposed a draft.", evidence: ["C.R1.TURN1"] };
  const analysis = { ...result, findings: [{ title: "Draft creation", claims: [claim] }] };

  const { html } = await compare(await collectInvestigations(), analysis);

  const finding = section(html, "Draft creation</h2>", "</article>");
  expect(finding).toContain(claim.statement);
  expect(finding).toContain('popovertarget="record-C.R1.TURN1"');
});

test("a Recommendation follows the assessment when there is one", async () => {
  const recommendation = { statement: "Repeat the task.", evidence: ["B.TASK", "C.TASK"] };

  const { html } = await compare(await collectInvestigations(), { ...result, recommendation });

  const assessment = section(html, "<h2>Assessment</h2>", "</article>");
  expect(assessment.split("<h2>Recommendation</h2>")[1]).toContain(recommendation.statement);
});

test("the report has no Recommendation when the analyst made none", async () => {
  const { html } = await compare(await collectInvestigations(), result);

  expect(html).not.toContain("Recommendation");
});

test("every Record linked from the report opens exactly once", async () => {
  const investigations = await collectInvestigations();
  replaceRecords(investigations.after, { MODEL: "another model" });

  const { html } = await compare(investigations, result);

  const linked = [...html.matchAll(/<button popovertarget="record-([^"]+)"/g)].map(([, id]) => id);
  const opened = [...html.matchAll(/<aside popover id="record-([^"]+)"/g)].map(([, id]) => id);
  expect(new Set(opened)).toEqual(new Set(linked));
  expect(opened).toHaveLength(new Set(opened).size);
  expect(opened).toEqual(
    expect.arrayContaining([
      "B.TASK",
      "C.TASK",
      "B.R1.PLAN",
      "B.R1.REF",
      "C.R1.AFTER",
      "C.R1.STEP1",
      "C.MODEL",
    ]),
  );
});

test("cited turns and reflections show the request settings behind them", async () => {
  const evidence = ["B.R1.REFLECTION", "C.R1.TURN1", "C.R1.REF"];
  const claims = [{ statement: "The actors responded.", evidence }];

  const { html } = await compare(await collectInvestigations(), {
    ...result,
    findings: [{ title: "Responses", claims }],
  });

  for (const [id, request] of [
    ["B.R1.REFLECTION", "B.R1.REQUEST2"],
    ["C.R1.TURN1", "C.R1.REQUEST1"],
    ["C.R1.REF", "C.R1.REQUEST3"],
  ]) {
    const popover = section(html, `<aside popover id="record-${id}">`, "</aside>");
    expect(popover).toContain(`<summary>Request settings · ${request}</summary>`);
    expect(popover).toContain("max_tokens");
  }
});

test("the Change, its context and the source hashes are saved beside the report", async () => {
  const investigations = await collectInvestigations();
  const context = ["--intent", "Fewer errors", "--finding", "Missing drafts"];

  const { readJson } = await compare(investigations, result, ...context);

  expect(readJson("comparison.json")).toEqual({
    change: "Clarify <create>",
    intent: "Fewer errors",
    finding: "Missing drafts",
    baseline: { prefix: "B.", sha256: loadCompleted(investigations.baseline).sha256 },
    after: { prefix: "C.", sha256: loadCompleted(investigations.after).sha256 },
  });
});

test("source hashes are not sent to Codex", async () => {
  const investigations = await collectInvestigations();

  const { codex } = await compare(investigations, result);

  const invocation = JSON.stringify(codex.invocation());
  expect(invocation).not.toContain(loadCompleted(investigations.baseline).sha256);
  expect(invocation).not.toContain(loadCompleted(investigations.after).sha256);
});

test("the developer's context reaches the analyst as written and the report as plain text", async () => {
  const context = ["--intent", "Fewer <errors>", "--finding", "Missing <drafts>"];

  const { prompt, html } = await compare(await collectInvestigations(), result, ...context);

  for (const text of ["Clarify <create>", "Fewer <errors>", "Missing <drafts>"]) {
    expect(prompt).toContain(text);
    expect(html).toContain(text.replace("<", "&lt;").replace(">", "&gt;"));
    expect(html).not.toContain(text);
  }
});

test.each([
  ["Planning request", "TASK", "Plan a shorter cycle"],
  ["Reflection instructions", "FOLLOWUP", "Was this useful?"],
  ["Actor model", "MODEL", "another model"],
  ["Execution limits", "LIMITS", { turns: 3 }],
  ["Starting state", "R1.BEFORE", { cycles: [], issues: [] }],
  ["Advertised interface", "R1.INTERFACE", { tools: [] }],
  ["Initial request settings", "R1.REQUEST1", { system: "new system prompt" }],
])("a different %s is flagged to the analyst and in the report", async (label, id, value) => {
  const investigations = await collectInvestigations();
  replaceRecords(investigations.after, { [id]: value });

  const { prompt, html } = await compare(investigations, result);

  expect(prompt).toContain(`Differences or gaps across Runs and Investigations include ${label}.`);
  expect(section(html, `<summary>${label}</summary>`, "</details>")).toContain(`record-C.${id}`);
});

async function collectFiveRuns(dir: string) {
  actor(...Array.from({ length: 5 }, () => [stop("None"), stop("Fine")]).flat());
  await collect(dir, 5);
}

test("a different number of Runs is flagged to the analyst and in the report", async () => {
  const investigations = await collectInvestigations();
  await collectFiveRuns(investigations.after);

  const { prompt, html } = await compare(investigations, result);

  expect(html).toContain("After the Change · 5 Runs");
  for (const text of [prompt, html]) expect(text).toContain("include Run count.");
});

test("a condition is flagged even when only the last Run differs", async () => {
  const investigations = await collectInvestigations();
  await collectFiveRuns(investigations.after);
  replaceRecords(investigations.after, { "R5.BEFORE": { cycles: [], issues: [] } });

  const { prompt, html } = await compare(investigations, result);

  expect(prompt).toContain("include Run count, Starting state.");
  expect(section(html, "<summary>Starting state</summary>", "</details>")).toContain("C.R5.BEFORE");
});

test("settings missing from a Run are reported as missing instead of matching", async () => {
  const investigations = await collectInvestigations();
  replaceRecords(investigations.after, { "R1.REQUEST1": undefined });

  const { prompt, html } = await compare(investigations, result);

  for (const text of [prompt, html]) expect(text).toContain("Missing C.R1.REQUEST1");
  const available = section(html, "(Missing C.R1.REQUEST1)</summary>", "</details>");
  expect(available).toContain("record-B.R1.REQUEST1");
});

test("a cited turn explains that its settings are unavailable and doesn't link to them", async () => {
  const investigations = await collectInvestigations();
  replaceRecords(investigations.after, { "R1.REQUEST1": undefined });
  const claims = [{ statement: "Draft proposed.", evidence: ["C.R1.TURN1"] }];

  const { html } = await compare(investigations, {
    ...result,
    findings: [{ title: "Draft", claims }],
  });

  expect(html).toContain("Request settings unavailable · C.R1.REQUEST1");
  expect(html).not.toContain('popovertarget="record-C.R1.REQUEST1"');
});

test("copied Records are flagged together with the settings both copies lack", async () => {
  const investigations = await collectInvestigations();
  const { baseline, after } = investigations;
  replaceRecords(baseline, { "R1.REQUEST1": undefined });
  for (const file of ["records.json", "harbor.json"]) {
    copyFileSync(join(baseline, file), join(after, file));
  }

  const { prompt, html } = await compare(investigations, result);

  for (const text of [prompt, html]) {
    expect(text).toContain("identical Records");
    expect(text).toContain("Missing B.R1.REQUEST1, C.R1.REQUEST1");
    expect(text).not.toContain("Runs are independent");
  }
});

test("the same directory cannot stand for both Investigations", async () => {
  const { dir, baseline } = await collectInvestigations();
  const codex = installCodex(dir);

  const args = compareArgs({ baseline, after: `${baseline}/.` });

  await expect(run(args, dir)).rejects.toThrow("two different");
  expect(codex.invocations()).toHaveLength(0);
});

test("two directories sharing one Records file cannot stand for separate Investigations", async () => {
  const { dir, baseline } = await collectInvestigations();
  const linked = join(dir, "linked");
  mkdirSync(linked);
  linkSync(join(baseline, "records.json"), join(linked, "records.json"));
  copyFileSync(join(baseline, "harbor.json"), join(linked, "harbor.json"));
  const codex = installCodex(dir);

  await expect(run(compareArgs({ baseline, after: linked }), dir)).rejects.toThrow("two different");
  expect(codex.invocations()).toHaveLength(0);
});

test("replaced Records are refused before calling Codex", async () => {
  const investigations = await collectInvestigations();
  const { dir, after } = investigations;
  writeFileSync(join(after, "records.json"), "{}");
  const codex = installCodex(dir);

  await expect(run(compareArgs(investigations), dir)).rejects.toThrow(
    "completed Harbor Investigation",
  );
  expect(codex.invocations()).toHaveLength(0);
});

test.each([
  ["a missing assessment", { findings: [] }, /assessment/],
  [
    "an unqualified Finding citation",
    {
      ...result,
      findings: [{ title: "Draft", claims: [{ statement: "Created", evidence: ["R1.TURN1"] }] }],
    },
    /Unknown Evidence/,
  ],
  ["an empty assessment", { ...result, assessment: [] }, /assessment/],
  [
    "a one-sided Claim after a valid assessment Claim",
    { ...result, assessment: [draftClaim, { ...draftClaim, evidence: ["C.R1.AFTER"] }] },
    /both Investigations/,
  ],
  [
    "an unqualified Recommendation citation",
    { ...result, recommendation: { statement: "Keep it", evidence: ["R1.PLAN"] } },
    /Unknown Evidence/,
  ],
  [
    "a citation to a Run that never happened",
    { ...result, assessment: [{ ...draftClaim, evidence: ["B.R1.AFTER", "C.R2.AFTER"] }] },
    /Unknown Evidence/,
  ],
] as const)("rejects %s before publishing", async (_reason, analysis, error) => {
  const investigations = await collectInvestigations();
  const { dir } = investigations;
  installCodex(dir, { result: JSON.stringify(analysis) });
  const reports = join(dir, "reports");

  await expect(run(compareArgs(investigations), reports)).rejects.toThrow(error);
  expect(existsSync(reports)).toBe(false);
});

test.each([
  [],
  ["--change", " "],
  ["--change", "x", "--change", "y"],
  ["--change", "x", "--finding", ""],
])("requires unambiguous developer context %#", async (...args: string[]) => {
  await expect(
    run(["compare", "--codex", "--baseline", "before", "--after", "after", ...args], "."),
  ).rejects.toThrow("Usage");
});
