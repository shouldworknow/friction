import {
  linkSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempDisposableSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, expect, test, vi } from "vite-plus/test";
import { installCodex } from "@friction/analysis/testing";
import { actor, calls, create, stop } from "../execution/testing.ts";
import { complete, loadCompleted } from "../execution/records.ts";
import { collect } from "../execution/run.ts";
import { run } from "./cli.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const assessment = {
  statement: "Only the second actor saved a draft.",
  evidence: ["B.R1.AFTER", "C.R1.AFTER"],
};
const result = { assessment: [assessment], recommendation: null, findings: [] };

async function investigations(dir: string) {
  const baseline = join(dir, "baseline");
  const after = join(dir, "after");
  mkdirSync(baseline);
  mkdirSync(after);
  const requests = actor(
    stop("No plan"),
    stop("Unclear"),
    calls(create),
    stop("Saved"),
    stop("Easy"),
  );
  await collect(baseline);
  await collect(after);
  vi.stubEnv("FRICTION_ANTHROPIC_API_KEY", undefined);
  const args = [
    "compare",
    "--codex",
    "--baseline",
    baseline,
    "--after",
    after,
    "--change",
    "Clarify <create>",
  ];
  return { args, baseline, after, requests };
}

test("compares completed Investigations once with independent draft checks and cited assessment", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "compare-"));
  const { args, requests } = await investigations(dir.path);
  const findings = [
    {
      title: "Draft creation",
      claims: [{ statement: "The actor proposed a draft.", evidence: ["C.R1.TURN1"] }],
    },
  ];
  const handoff = { statement: "Handoffs differed.", evidence: ["B.R1.PLAN", "C.R1.PLAN"] };
  const comparison = { ...result, assessment: [assessment, handoff], findings };
  const codex = installCodex(dir.path, { result: JSON.stringify(comparison) });
  const report = await run(args, dir.path);
  expect(codex.invocations()).toHaveLength(1);
  const invocation = codex.invocation();
  expect(requests).toHaveLength(5);
  expect(invocation).toMatchObject({
    schema: {
      required: ["assessment", "recommendation", "findings"],
      properties: { assessment: { type: "array", minItems: 1 } },
    },
  });
  expect(invocation.prompt).toContain("No differences detected");
  expect(invocation.prompt).toContain("Clarify <create>");
  expect(invocation.prompt).toContain("not paired");
  expect(invocation).toMatchObject({
    records: {
      "B.R1.PLAN": "No plan",
      "C.R1.PLAN": "Saved",
      "C.R1.TURN1": { request: "C.R1.REQUEST1" },
    },
  });
  expect(JSON.parse(readFileSync(join(dirname(report), "analysis.json"), "utf8"))).toEqual(
    comparison,
  );
  const html = readFileSync(report, "utf8");
  expect(html).toContain("Clarify &lt;create&gt;");
  expect(html).toContain("No draft saved");
  expect(html).toContain("cycle-14");
  expect(html).toContain(assessment.statement);
  const decision = html.split("<h2>Assessment</h2>")[1]?.split("</article>")[0];
  expect(decision?.split(handoff.statement)[0]).toContain("B.R1.AFTER");
  expect(decision?.split(handoff.statement)[1]).toContain("C.R1.PLAN");
  expect(html).toContain("The actor proposed a draft.");
  expect(html).toContain('id="record-C.R1.TURN1"');
  expect(html).toContain("C.R1.REQUEST1");
  expect(html).not.toContain("Recommendation");
  for (const id of ["B.R1.AFTER", "C.R1.AFTER", "C.R1.STEP1", "B.R1.REF"]) {
    expect(html).toContain('popovertarget="record-' + id + '"');
    expect(html.split('id="record-' + id + '"')).toHaveLength(2);
  }
});

test("cited turns and reflections expose the request settings even when conditions match", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "requests-"));
  const { args } = await investigations(dir.path);
  const claim = {
    statement: "The actors responded.",
    evidence: ["B.R1.REFLECTION", "C.R1.TURN1", "C.R1.REF"],
  };
  const comparison = { ...result, findings: [{ title: "Responses", claims: [claim] }] };
  installCodex(dir.path, { result: JSON.stringify(comparison) });

  const html = readFileSync(await run(args, dir.path), "utf8");
  for (const [source, request] of [
    ["B.R1.REFLECTION", "B.R1.REQUEST2"],
    ["C.R1.TURN1", "C.R1.REQUEST1"],
    ["C.R1.REF", "C.R1.REQUEST3"],
  ]) {
    const popover = html.split(`<aside popover id="record-${source}">`)[1]?.split("</aside>")[0];
    expect(popover).toContain(`<summary>Request settings · ${request}</summary>`);
    expect(popover).toContain("max_tokens");
  }
});

test("keeps the Change and original Records hashes with the report, local to the developer", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "sources-"));
  const { args, baseline, after } = await investigations(dir.path);
  const codex = installCodex(dir.path, { result: JSON.stringify(result) });
  const report = await run(
    [...args, "--intent", "Fewer errors", "--finding", "Missing drafts"],
    dir.path,
  );

  const beforeHash = loadCompleted(baseline).sha256;
  const afterHash = loadCompleted(after).sha256;
  expect(JSON.parse(readFileSync(join(dirname(report), "comparison.json"), "utf8"))).toEqual({
    change: "Clarify <create>",
    intent: "Fewer errors",
    finding: "Missing drafts",
    baseline: { prefix: "B.", sha256: beforeHash },
    after: { prefix: "C.", sha256: afterHash },
  });
  const invocation = JSON.stringify(codex.invocation());
  expect(invocation).not.toContain(beforeHash);
  expect(invocation).not.toContain(afterHash);
});

test("warns both readers about differing conditions across all Runs without blocking analysis", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "conditions-"));
  const { args, after } = await investigations(dir.path);
  actor(...Array.from({ length: 5 }, () => [stop("None"), stop("Fine")]).flat());
  const { records } = await collect(after, 5);
  records["MODEL"] = "another model";
  records["TASK"] = "Plan a shorter cycle";
  records["FOLLOWUP"] = "Was this useful?";
  records["LIMITS"] = { turns: 3 };
  records["R5.BEFORE"] = { cycles: [], issues: [] };
  records["R4.INTERFACE"] = { tools: [] };
  records["R3.REQUEST1"] = { system: "new system prompt" };
  writeFileSync(join(after, "records.json"), JSON.stringify(records));
  complete(after, 5);
  const recommendation = {
    statement: "Repeat with the same task.",
    evidence: ["B.TASK", "C.TASK"],
  };
  const codex = installCodex(dir.path, {
    result: JSON.stringify({
      ...result,
      assessment: [{ statement: "Inconclusive", evidence: ["B.MODEL", "C.MODEL"] }],
      recommendation,
    }),
  });
  const report = await run(
    [...args, "--intent", "Fewer errors", "--finding", "Missing <drafts>"],
    dir.path,
  );
  const html = readFileSync(report, "utf8");
  const { prompt } = codex.invocation();
  for (const text of [
    "Run count",
    "Planning request",
    "Reflection instructions",
    "Actor model",
    "Execution limits",
    "Starting state",
    "Advertised interface",
    "Initial request settings",
    "Fewer errors",
  ]) {
    expect(prompt).toContain(text);
    expect(html).toContain(text);
  }
  expect(prompt).toContain("Missing <drafts>");
  expect(html).toContain("Missing &lt;drafts&gt;");
  expect(html).toContain("After the Change · 5 Runs");
  expect(html).toContain("Recommendation");
  expect(html).toContain(recommendation.statement);
  expect(html).toContain('id="record-C.R5.BEFORE"');
  expect(html).toContain('id="record-C.R3.REQUEST1"');
});

test("refuses a repeated directory or replaced Records before calling Codex", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "invalid-"));
  const { args, baseline, after } = await investigations(dir.path);
  const codex = installCodex(dir.path);
  const repeated = args.with(args.indexOf(after), baseline + "/.");
  await expect(run(repeated, dir.path)).rejects.toThrow("two different");
  writeFileSync(join(after, "records.json"), "{}");
  await expect(run(args, dir.path)).rejects.toThrow("completed Harbor Investigation");
  expect(codex.invocations()).toHaveLength(0);
});

test.each([
  [{ findings: [] }, /assessment/],
  [
    {
      ...result,
      findings: [{ title: "Draft", claims: [{ statement: "Created", evidence: ["R1.TURN1"] }] }],
    },
    /Unknown Evidence/,
  ],
  [{ ...result, assessment: [] }, /assessment/],
  [
    { ...result, assessment: [assessment, { ...assessment, evidence: ["C.R1.AFTER"] }] },
    /both Investigations/,
  ],
  [
    { ...result, recommendation: { statement: "Keep it", evidence: ["R1.PLAN"] } },
    /Unknown Evidence/,
  ],
  [
    { ...result, assessment: [{ ...assessment, evidence: ["B.R1.AFTER", "C.R2.AFTER"] }] },
    /Unknown Evidence/,
  ],
] as const)("rejects an unsupported decision before publishing %#", async (candidate, error) => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "citation-"));
  const { args } = await investigations(dir.path);
  installCodex(dir.path, { result: JSON.stringify(candidate) });
  const reports = join(dir.path, "reports");
  await expect(run(args, reports)).rejects.toThrow(error);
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

test("warns when distinct inputs may be copies of the same Investigation", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "copies-"));
  const { args, baseline, after } = await investigations(dir.path);
  const { records } = loadCompleted(baseline);
  const { ["R1.REQUEST1"]: _settings, ...withoutSettings } = records;
  writeFileSync(join(baseline, "records.json"), JSON.stringify(withoutSettings));
  complete(baseline, 1);
  for (const file of ["records.json", "harbor.json"])
    copyFileSync(join(baseline, file), join(after, file));
  const codex = installCodex(dir.path, {
    result: JSON.stringify({
      ...result,
      assessment: [{ ...assessment, statement: "Inconclusive" }],
    }),
  });
  const html = readFileSync(await run(args, dir.path), "utf8");
  for (const text of [html, codex.invocation().prompt]) {
    expect(text).toContain("identical Records");
    expect(text).toContain("Missing B.R1.REQUEST1, C.R1.REQUEST1");
  }
  expect(html).not.toContain("Runs are independent");
});

test("two directories sharing one Records file cannot stand for separate Investigations", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "shared-"));
  const { args, baseline, after } = await investigations(dir.path);
  const linked = join(dir.path, "linked");
  mkdirSync(linked);
  linkSync(join(baseline, "records.json"), join(linked, "records.json"));
  copyFileSync(join(baseline, "harbor.json"), join(linked, "harbor.json"));
  const codex = installCodex(dir.path);
  await expect(run(args.with(args.indexOf(after), linked), dir.path)).rejects.toThrow(
    "two different",
  );
  expect(codex.invocations()).toHaveLength(0);
});

test("marks missing initial settings as unknown and links only available Records", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "missing-"));
  const { args, after } = await investigations(dir.path);
  const { records } = loadCompleted(after);
  const remaining = Object.entries(records).filter(([id]) => id !== "R1.REQUEST1");
  writeFileSync(join(after, "records.json"), JSON.stringify(Object.fromEntries(remaining)));
  complete(after, 1);
  const claim = { statement: "Draft proposed.", evidence: ["C.R1.TURN1"] };
  const comparison = { ...result, findings: [{ title: "Draft", claims: [claim] }] };
  const codex = installCodex(dir.path, { result: JSON.stringify(comparison) });
  const html = readFileSync(await run(args, dir.path), "utf8");
  expect(html).toContain("Request settings unavailable · C.R1.REQUEST1");
  expect(codex.invocation().prompt).toContain("Missing C.R1.REQUEST1");
  expect(html).toContain("Missing C.R1.REQUEST1");
  expect(html).not.toContain('popovertarget="record-C.R1.REQUEST1"');
});
