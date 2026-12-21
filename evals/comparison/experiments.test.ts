import { expect, test } from "vite-plus/test";
import { archive, reviewRuns } from "./experiments.ts";

const totalOnly = reviewRuns("total-only");
const itemized = reviewRuns("itemized");
const count = reviewRuns("project-count");

test("all fifteen Runs share recorded starting conditions but lack original provider requests", () => {
  const baseline = archive("total-only");
  for (const group of ["total-only", "itemized", "project-count"] as const) {
    const records = archive(group);
    for (const key of ["TASK", "MODEL", "LIMITS", "FOLLOWUP"])
      expect(records[key]).toEqual(baseline[key]);
    for (let i = 1; i <= 5; i++) {
      expect(records["R" + i + ".BEFORE"]).toEqual(baseline["R1.BEFORE"]);
      expect(records["R" + i + ".INTERFACE"]).toEqual(baseline["R1.INTERFACE"]);
      expect(records["R" + i + ".REQUEST1"]).toBeUndefined();
    }
  }
});

test("exact handoffs improved while the headline totals were already accurate", () => {
  expect(totalOnly.map((run) => run.exact)).toEqual([false, false, false, true, true]);
  expect(itemized.every((run) => run.exact)).toBe(true);
  expect(count.every((run) => run.exact)).toBe(true);
  for (const run of [...totalOnly, ...itemized, ...count]) {
    expect(run.totals).toEqual([run.points]);
    expect(run.points).toBeLessThanOrEqual(30);
  }
  expect(count[2]?.subtotals).toBe(25);
  expect(count[2]?.points).toBe(26);
});

test("coverage of both CSV fixes varied and every assignment was the last call", () => {
  const groups = [totalOnly, itemized, count];
  expect(groups.map((group) => group.filter((run) => run.bothFixes).length)).toEqual([4, 2, 4]);
  expect(groups.map((group) => group.reduce((sum, run) => sum + run.calls, 0))).toEqual([
    46, 48, 47,
  ]);
  for (const run of groups.flat()) {
    expect(run.edits).toEqual([run.calls]);
  }
});

test("every search that surfaced PLT-39 was chosen before the project count arrived", () => {
  expect(count.map((run) => [run.countTurn, run.searchTurn, run.foundTurn, run.bothFixes])).toEqual(
    [
      [2, 1, 1, true],
      [1, 1, 1, true],
      [1, 1, 1, true],
      [1, 1, 1, true],
      [1, 2, undefined, false],
    ],
  );
});
