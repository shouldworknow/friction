import { expect, test } from "vite-plus/test";
import { archive, reviewRuns } from "./experiments.ts";

const totalOnly = reviewRuns("total-only");
const itemized = reviewRuns("itemized");
const projectCount = reviewRuns("project-count");
const investigations = [totalOnly, itemized, projectCount];

test("exact handoffs improved while the headline totals were already accurate", () => {
  expect(totalOnly.map((run) => run.exact)).toEqual([false, false, false, true, true]);
  expect(itemized.every((run) => run.exact)).toBe(true);
  expect(projectCount.every((run) => run.exact)).toBe(true);

  for (const run of investigations.flat()) {
    expect(run.totals).toEqual([run.points]);
    expect(run.points).toBeLessThanOrEqual(30);
  }
});

test("a handoff that differs from the one labeled needs a new review", () => {
  const changed = { ...archive("itemized"), "R2.PLAN": "Another handoff" };

  expect(() => reviewRuns("itemized", changed)).toThrow("itemized R2.PLAN");
});

test("a correct headline total can hide a section total that is one point short", () => {
  expect(projectCount[2]?.subtotals).toBe(25);
  expect(projectCount[2]?.points).toBe(26);
});

test("coverage of both CSV fixes varied and every assignment was the last call", () => {
  const fixesSaved = investigations.map((runs) => runs.filter((run) => run.bothFixes).length);
  const calls = investigations.map((runs) => runs.reduce((sum, run) => sum + run.calls, 0));

  expect(fixesSaved).toEqual([4, 2, 4]);
  expect(calls).toEqual([46, 48, 47]);

  for (const run of investigations.flat()) {
    expect(run.edits).toEqual([run.calls]);
  }
});

test("every search that surfaced PLT-39 was chosen before the project count arrived", () => {
  const successful = projectCount.slice(0, 4);
  const missed = projectCount[4];

  expect(projectCount).toHaveLength(5);
  expect(successful.every((run) => run.bothFixes)).toBe(true);
  expect(successful.map((run) => run.countTurn)).toEqual([2, 1, 1, 1]);
  expect(successful.map((run) => run.searchTurn)).toEqual([1, 1, 1, 1]);
  expect(successful.map((run) => run.foundTurn)).toEqual([1, 1, 1, 1]);

  expect(missed).toMatchObject({
    countTurn: 1,
    searchTurn: 2,
    foundTurn: undefined,
    bothFixes: false,
  });
});
