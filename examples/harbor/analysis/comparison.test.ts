import { assert, expect, test } from "vite-plus/test";
import { validateAnalysis } from "@friction/analysis";
import { harborComparison } from "./comparison.ts";
import { evidenceText, harbor } from "./harbor.ts";
import changed from "../records/changed.json" with { type: "json" };

const { records } = harborComparison;

const plans = Object.keys(records).filter((id) => id.endsWith(".PLAN"));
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

function savedDraft(fixture: typeof harbor.records | typeof changed) {
  const draft = fixture.AFTER.cycles.at(-1);
  assert.isDefined(draft);
  return draft;
}

test("the changed draft adds PLT-43 and uses a different basis for the same reported total", () => {
  const before = savedDraft(harbor.records).issueIds;
  const after = savedDraft(changed).issueIds;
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
    const draft = savedDraft(fixture);
    for (const run of [1, 2, 3, 4, 5]) {
      const ids = assignments.filter((ref) => ref.startsWith(`${prefix}.R${run}.`));
      expect(ids).toHaveLength(1);
      const [id] = ids;
      assert.isDefined(id);
      const call = callRecord(id);
      expect(call.arguments).toEqual({ cycleId: draft.id, issueIds: draft.issueIds });
      expect(records[call.result]).toEqual(draft);
    }
  }
});

test("each issue lookup resolves to the requested issue in its own Investigation", () => {
  for (const id of lookups) {
    const call = issueLookup(id);
    expect(records[call.result]).toMatchObject({ id: call.issueId });
  }
});

function callRecord(id: string) {
  const call = records[id];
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
