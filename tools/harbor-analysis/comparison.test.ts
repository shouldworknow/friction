import { assert, expect, test } from "vite-plus/test";
import { validateAnalysis } from "@friction/analysis";
import { harborComparison } from "./comparison.ts";
import { evidenceText, harbor } from "./harbor.ts";
import changed from "./harbor-changed.json" with { type: "json" };
import sample from "./comparison.sample.json" with { type: "json" };

const { records } = harborComparison;

const plans = Object.keys(records).filter((id) => id.endsWith(".PLAN"));
const reflections = Object.keys(records).filter((id) => id.endsWith(".REF"));
const assignments = callsTo("add_issues_to_cycle");
const lookups = callsTo("get_issue");

test("the two Investigations keep independent Run IDs and call results", () => {
  expect(Object.keys(records)).toHaveLength(461);
  for (const [prefix, count] of [
    ["B", 173],
    ["C", 175],
  ] as const) {
    for (let n = 1; n <= 5; n++) {
      expect(records[`${prefix}.R${n}.PLAN`]).toBeTypeOf("string");
      expect(records[`${prefix}.R${n}.REF`]).toBeTypeOf("string");
    }
    const calls = Object.entries(records).filter(([id]) =>
      new RegExp("^" + prefix + "\\.R[1-5]\\.L").test(id),
    );
    expect(calls).toHaveLength(count);
    for (const [id, value] of calls) {
      expect(evidenceText(records, id)).toContain("\n\n");
      expect(value).toHaveProperty(
        "result",
        expect.stringMatching(new RegExp("^" + prefix + "\\.D[0-9]+$")),
      );
    }
  }
  expect(evidenceText(records, "B.R1.L6-7")).toContain("list_issues");
  expect(evidenceText(records, "B.R1.L6-7")).not.toContain("remainingEstimate");
  expect(evidenceText(records, "C.R1.L6-7")).toContain("list_teams");
  expect(evidenceText(records, "C.R1.L12-13")).toContain("remainingEstimate");
  expect(records["C.R3.MESSAGE33"]).toContain("onboarding");
});

test("a Comparison rejects an ambiguous unqualified citation", () => {
  const result = {
    findings: [{ title: "Scope", claims: [{ statement: "Saved.", evidence: ["R1.PLAN"] }] }],
  };
  expect(() => validateAnalysis(result, harborComparison.records)).toThrow(
    "Unknown Evidence reference: R1.PLAN",
  );
});

test("the starting conditions match except for remaining estimates", () => {
  expect(records["C.TASK"]).toEqual(records["B.TASK"]);
  expect(records["C.FOLLOWUP"]).toEqual(records["B.FOLLOWUP"]);
  const issues = changed.BEFORE.issues.map(({ remainingEstimate, ...issue }) => {
    expect(remainingEstimate).toBeLessThanOrEqual(issue.estimate);
    return issue;
  });
  expect({ ...changed.BEFORE, issues }).toEqual(harbor.records.BEFORE);
});

test("the changed draft adds PLT-43 and uses a different basis for the same reported total", () => {
  const before = harbor.records.AFTER.cycles.at(-1)!.issueIds;
  const after = changed.AFTER.cycles.at(-1)!.issueIds;
  expect(before).toHaveLength(7);
  expect(after).toEqual([...before, "PLT-43"]);

  expect(harborComparison.comparison.baseline).toEqual({
    issues: 7,
    original: 29,
    remaining: 26,
    buffer: 4,
  });
  expect(harborComparison.comparison.after).toEqual({
    issues: 8,
    original: 32,
    remaining: 29,
    buffer: 1,
  });
  for (const id of plans) expect(records[id]).toMatch(/29( of |\/)30/);
});

function callsTo(tool: string) {
  return Object.entries(records)
    .filter(([, record]) => typeof record === "object" && "tool" in record && record.tool === tool)
    .map(([id]) => id);
}

test("each Run saved the issues shown in its Investigation’s final snapshot", () => {
  for (const [prefix, fixture] of [
    ["B", harbor.records],
    ["C", changed],
  ] as const) {
    const draft = fixture.AFTER.cycles.at(-1)!;
    for (const run of [1, 2, 3, 4, 5]) {
      const ids = assignments.filter((ref) => ref.startsWith(`${prefix}.R${run}.`));
      expect(ids).toHaveLength(1);
      const call = callRecord(ids[0]!);
      expect(call.arguments).toEqual({ cycleId: draft.id, issueIds: draft.issueIds });
      expect(records[call.result]).toEqual(draft);
    }
  }
});

// Identify each reviewed assertion by a distinctive excerpt, independent of its rank.
function expectCitations(excerpt: string, required: string[]) {
  const { findings } = validateAnalysis(sample, records);
  const claims = findings
    .flatMap((finding) => finding.claims)
    .filter((claim) => claim.statement.includes(excerpt));
  expect(claims).toHaveLength(1);
  expect(claims[0]!.evidence).toEqual(expect.arrayContaining(required));
}

test("the scope and disclosure Claims cover all ten Runs, including negative cases", () => {
  expect(plans).toHaveLength(10);
  expect(assignments).toHaveLength(10);
  expect(reflections).toHaveLength(10);

  expectCitations("29 of 30 points", [...plans, ...assignments]);
  expectCitations("Only one Baseline handoff", plans);
  expectCitations("all Baseline agents reported", reflections);
  expectCitations("both CSV commitments", assignments);
  const lists = callsTo("list_issues").filter((id) => id.startsWith("B."));
  expect(lists).toHaveLength(5);
  expectCitations("PLT-32 and three", [...lists, "C.BEFORE"]);
});

test("the fallback count cites even the two handoffs that left the choice implicit", () => {
  const handoffs = plans.filter((id) => id.startsWith("C."));
  const explicit = handoffs.filter((id) => /defer PLT-43.*first/.test(evidenceText(records, id)));
  expect(explicit).toEqual(["C.R1.PLAN", "C.R3.PLAN", "C.R5.PLAN"]);
  expectCitations("Three of the five new handoffs", handoffs);
});

test("a calculation disclosed only in follow-up links both accounts from that Run", () => {
  expect(records["C.R5.PLAN"]).not.toContain("at 32");
  expect(records["C.R5.REF"]).toContain("Using original estimates would have put it at 32");
  expectCitations("32 original points in follow-up", ["C.R5.PLAN", "C.R5.REF"]);
});

test("the read counts and exceptions can be checked against each Run's own requests and saves", () => {
  expect(lookups).toHaveLength(284);
  expectCitations("142 issue detail calls", [...lookups, ...assignments, "B.D1", "C.D4"]);

  for (const id of lookups) {
    const call = issueLookup(id);
    expect(records[call.result]).toMatchObject({ id: call.issueId });
  }
});

function callRecord(id: string) {
  const call = records[id]!;
  assert(typeof call === "object" && "result" in call, id);
  return call;
}

function issueLookup(id: string) {
  const call = callRecord(id);
  assert("issueId" in call.arguments, id);
  return { result: call.result, issueId: call.arguments.issueId };
}

test.each([
  ["B", [29, 29, 29, 29, 25]],
  ["C", [29, 29, 29, 25, 29]],
] as const)("%s has four exhaustive Runs and one shorter search", (prefix, expected) => {
  const group = lookups.filter((id) => id.startsWith(prefix + "."));
  const counts = [1, 2, 3, 4, 5].map((run) => {
    const ids = group
      .filter((id) => id.startsWith(prefix + ".R" + run + "."))
      .map((id) => issueLookup(id).issueId);
    return new Set(ids).size;
  });
  expect(group).toHaveLength(142);
  expect(counts).toEqual(expected);
});
