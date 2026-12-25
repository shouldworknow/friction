import { assert, expect, test } from "vite-plus/test";
import { validateAnalysis } from "@friction/analysis";
import { harborComparison } from "./comparison.ts";
import { evidenceText, harbor } from "./harbor.ts";
import changed from "../records/changed.json" with { type: "json" };

const { records, comparison } = harborComparison;

const baseline = { prefix: "B", saved: harbor.records };
const after = { prefix: "C", saved: changed };

function idsMatching(pattern: RegExp) {
  return Object.keys(records).filter((id) => pattern.test(id));
}

function callRecord(id: string) {
  const call = records[id];
  assert(typeof call === "object" && "result" in call, id);
  return call;
}

function callsTo(tool: string, prefix: string) {
  return idsMatching(new RegExp(`^${prefix}\\.R[1-5]\\.L`)).filter(
    (id) => callRecord(id).tool === tool,
  );
}

function requestedIssue(id: string) {
  const { arguments: input } = callRecord(id);
  assert("issueId" in input, id);
  return input.issueId;
}

function savedDraft({ AFTER }: typeof harbor.records | typeof changed) {
  const draft = AFTER.cycles.at(-1);
  assert.isDefined(draft);
  return draft;
}

test("the Comparison keeps every Record of both Investigations under its own ID", () => {
  expect(Object.keys(records)).toHaveLength(461);
});

test.each([baseline, after])(
  "$prefix has a handoff and a reflection for all five Runs",
  (group) => {
    for (const run of [1, 2, 3, 4, 5]) {
      expect(records[`${group.prefix}.R${run}.PLAN`]).toBeTypeOf("string");
      expect(records[`${group.prefix}.R${run}.REF`]).toBeTypeOf("string");
    }
  },
);

test.each([
  ["B", 173],
  ["C", 175],
] as const)("each call in %s points to a response in the same Investigation", (prefix, count) => {
  const calls = idsMatching(new RegExp(`^${prefix}\\.R[1-5]\\.L`));

  expect(calls).toHaveLength(count);
  for (const id of calls) {
    const { result } = callRecord(id);
    expect(result).toMatch(new RegExp(`^${prefix}\\.D[0-9]+$`));
    expect(records).toHaveProperty([result]);
  }
});

test("only the Investigation after the Change shows remaining estimates", () => {
  expect(evidenceText(records, "B.R1.L6-7")).toContain("list_issues");
  expect(evidenceText(records, "B.R1.L6-7")).not.toContain("remainingEstimate");
  expect(evidenceText(records, "C.R1.L12-13")).toContain("remainingEstimate");
});

test("the same call ID stands for different calls in the two Investigations", () => {
  expect(evidenceText(records, "B.R1.L6-7")).toContain("list_issues");
  expect(evidenceText(records, "C.R1.L6-7")).toContain("list_teams");
});

test("messages the actor sent while working are kept", () => {
  expect(records["C.R3.MESSAGE33"]).toContain("onboarding");
});

test("a Comparison rejects an ambiguous unqualified citation", () => {
  const claim = { statement: "Saved.", evidence: ["R1.PLAN"] };

  expect(() =>
    validateAnalysis({ findings: [{ title: "Scope", claims: [claim] }] }, records),
  ).toThrow("Unknown Evidence reference: R1.PLAN");
});

test("both Investigations gave the actors the same instructions", () => {
  expect(records["C.TASK"]).toEqual(records["B.TASK"]);
  expect(records["C.FOLLOWUP"]).toEqual(records["B.FOLLOWUP"]);
});

test("Harbor started in the same state apart from remaining estimates", () => {
  const issues = changed.BEFORE.issues.map(({ remainingEstimate: _added, ...issue }) => issue);

  expect({ ...changed.BEFORE, issues }).toEqual(harbor.records.BEFORE);
});

test("no issue has more work remaining than its original estimate", () => {
  for (const { remainingEstimate, estimate } of changed.BEFORE.issues) {
    expect(remainingEstimate).toBeLessThanOrEqual(estimate);
  }
});

test("the later draft adds PLT-43 to the seven issues in the Baseline draft", () => {
  const { issueIds } = savedDraft(harbor.records);

  expect(issueIds).toHaveLength(7);
  expect(savedDraft(changed).issueIds).toEqual([...issueIds, "PLT-43"]);
});

test("draft totals use the same estimates for both Investigations", () => {
  expect(comparison.baseline).toEqual({ issues: 7, original: 29, remaining: 26, buffer: 4 });
  expect(comparison.after).toEqual({ issues: 8, original: 32, remaining: 29, buffer: 1 });
});

test("every handoff reports 29 of 30 points, although the drafts differ", () => {
  const plans = idsMatching(/\.PLAN$/);

  expect(plans).toHaveLength(10);
  for (const id of plans) expect(records[id]).toMatch(/29( of |\/)30/);
});

test.each([baseline, after])(
  "each Run in $prefix saved the issues in its final snapshot",
  ({ prefix, saved }) => {
    const draft = savedDraft(saved);

    for (const run of [1, 2, 3, 4, 5]) {
      const [id, ...others] = callsTo("add_issues_to_cycle", prefix).filter((call) =>
        call.startsWith(`${prefix}.R${run}.`),
      );
      assert.isDefined(id);
      expect(others).toEqual([]);

      const call = callRecord(id);
      expect(call.arguments).toEqual({ cycleId: draft.id, issueIds: draft.issueIds });
      expect(records[call.result]).toEqual(draft);
    }
  },
);

test.each(["B", "C"])("each issue lookup in %s returns the requested issue", (prefix) => {
  const lookups = callsTo("get_issue", prefix);

  expect(lookups).toHaveLength(142);
  for (const id of lookups) {
    expect(records[callRecord(id).result]).toMatchObject({ id: requestedIssue(id) });
  }
});

test.each([
  ["B", [29, 29, 29, 29, 25]],
  ["C", [29, 29, 29, 25, 29]],
] as const)("%s has four exhaustive Runs and one shorter search", (prefix, expected) => {
  const lookups = callsTo("get_issue", prefix);

  const distinctIssues = [1, 2, 3, 4, 5].map((run) => {
    const ownLookups = lookups.filter((id) => id.startsWith(`${prefix}.R${run}.`));
    return new Set(ownLookups.map(requestedIssue)).size;
  });

  expect(distinctIssues).toEqual(expected);
});
