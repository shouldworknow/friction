import { assert, expect, test } from "vite-plus/test";
import { validateAnalysis } from "@friction/analysis";
import { harborComparison } from "./comparison.ts";
import { evidenceText, harbor } from "./harbor.ts";
import changed from "./harbor-changed.json" with { type: "json" };
import sample from "./comparison.sample.json" with { type: "json" };

const { records } = harborComparison;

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

function points(ids: string[], field: "estimate" | "remainingEstimate") {
  return changed.BEFORE.issues
    .filter((issue) => ids.includes(issue.id))
    .reduce((total, issue) => total + issue[field], 0);
}

test("the changed draft adds PLT-43 while the reported totals use different estimates", () => {
  const before = harbor.records.AFTER.cycles.at(-1)!.issueIds;
  const after = changed.AFTER.cycles.at(-1)!.issueIds;
  expect(before).toHaveLength(7);
  expect(after).toEqual([...before, "PLT-43"]);
  expect(points(before, "estimate")).toBe(29);
  expect(points(before, "remainingEstimate")).toBe(26);
  expect(points(after, "estimate")).toBe(32);
  expect(points(after, "remainingEstimate")).toBe(29);
});

function callsTo(tool: string) {
  return Object.entries(records)
    .filter(([, record]) => typeof record === "object" && "tool" in record && record.tool === tool)
    .map(([id]) => id);
}

test("each Run saved the issues shown in its Investigation’s final snapshot", () => {
  const assignments = callsTo("add_issues_to_cycle");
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

test("the saved comparison supports draft membership and communication across all ten Runs", () => {
  const { findings } = validateAnalysis(sample, records);
  const plans = Object.keys(records).filter((id) => id.endsWith(".PLAN"));
  const assignments = callsTo("add_issues_to_cycle");
  expect(plans).toHaveLength(10);
  expect(assignments).toHaveLength(10);
  expect(findings[0]!.claims[0]!.evidence).toEqual(
    expect.arrayContaining([...plans, ...assignments]),
  );
  expect(findings[1]!.claims[0]!.evidence).toEqual(expect.arrayContaining(plans));
  expect(findings[1]!.claims[1]!.evidence).toEqual(
    expect.arrayContaining(Object.keys(records).filter((id) => id.endsWith(".REF"))),
  );
});

test("the read counts and exceptions can be checked against each Run's own requests and saves", () => {
  const lookups = callsTo("get_issue");
  expect(lookups).toHaveLength(284);
  const claim = sample.findings[3]!.claims.find((c) => c.statement.includes("142"));
  expect(claim?.evidence).toEqual(
    expect.arrayContaining([...lookups, ...callsTo("add_issues_to_cycle")]),
  );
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
  const lookups = callsTo("get_issue").filter((id) => id.startsWith(prefix + "."));
  const counts = [1, 2, 3, 4, 5].map((run) => {
    const ids = lookups
      .filter((id) => id.startsWith(prefix + ".R" + run + "."))
      .map((id) => issueLookup(id).issueId);
    return new Set(ids).size;
  });
  expect(lookups).toHaveLength(142);
  expect(counts).toEqual(expected);
});
