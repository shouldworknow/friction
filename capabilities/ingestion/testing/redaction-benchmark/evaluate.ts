import { isDeepStrictEqual } from "node:util";
import { inspect, validate } from "./inspect.ts";
import type { Scenario, Target, Unit } from "./cases.ts";

type Location = { at: string; start: number; end: number; reason: string };
export type Result = {
  output: string;
  detection: { possible: readonly Location[]; metadata: readonly unknown[] };
};

function validateDetection(detection: Result["detection"] | undefined) {
  if (!Array.isArray(detection?.possible) || !Array.isArray(detection.metadata))
    throw new Error("Incomplete detection");
}

function tally() {
  return { failed: 0, total: 0 };
}

function empty() {
  return {
    structure: tally(),
    relocated: tally(),
    metadata: tally(),
    missed: tally(),
    unnecessary: tally(),
    credentials: tally(),
    personal: tally(),
    preservation: tally(),
    failures: new Array<string>(),
  };
}

type Score = ReturnType<typeof empty>;

function check(
  report: Score,
  metric: Exclude<keyof Score, "failures">,
  passed: boolean,
  location: string,
) {
  report[metric].total++;
  if (!passed) {
    report[metric].failed++;
    report.failures.push(location + ": " + metric);
  }
}

function inspectOutput(unit: Unit, output: string) {
  try {
    return inspect(unit, output);
  } catch {
    return undefined;
  }
}

function contains(values: string[], needle: string) {
  const escaped = JSON.stringify(needle).slice(1, -1);
  return values.some((value) => value.includes(needle) || value.includes(escaped));
}

function checkPossible(
  report: Score,
  unit: Unit,
  possible: readonly Location[],
  fields: Map<string, string>,
  name: string,
) {
  const matched = new Set<number>();
  for (const [j, target] of unit.checks.entries()) {
    if (target.expect !== "flag") continue;
    const at = target.at ?? "";
    const start = fields.get(at)?.indexOf(target.value);
    const index = possible.findIndex(
      (w, k) =>
        !matched.has(k) &&
        w.at === at &&
        w.start === start &&
        w.end === w.start + target.value.length,
    );
    check(report, "missed", index >= 0, name + ", check " + (j + 1));
    if (index >= 0) matched.add(index);
  }
  for (const k of possible.keys())
    check(report, "unnecessary", matched.has(k), name + ", possible credential " + (k + 1));
}

type Inspection = ReturnType<typeof inspect>;
function isRetained(before: Inspection, after: Inspection | undefined, target: Target) {
  const at = target.at ?? "";
  const actual = after?.fields.get(at);
  if (before.fields.get(at) === target.value) return actual === target.value;
  return actual?.includes(target.value) ?? false;
}

function outputValues(response: Result, after: Inspection | undefined) {
  return [response.output, ...(after?.fields.values() ?? [])];
}

function checkContent(
  report: Score,
  checks: Target[],
  before: Inspection,
  after: Inspection | undefined,
  outputs: string[],
  name: string,
) {
  let intact = true;
  for (const [j, target] of checks.entries()) {
    const location = name + ", check " + (j + 1);
    const found = isRetained(before, after, target);
    if (target.required && !found) intact = false;
    if (target.expect !== "preserve")
      check(
        report,
        target.category ? "personal" : "credentials",
        !contains(outputs, target.value),
        location,
      );
    if (target.expect === "preserve") check(report, "preservation", found, location);
  }
  return intact;
}

export function sensitiveTargets(cases: Scenario[]) {
  return cases.flatMap((s) =>
    s.units.flatMap((u) => u.checks.filter((t) => t.expect !== "preserve")),
  );
}

function relocated(sensitive: Target[], unit: Unit, outputs: string[]) {
  return sensitive.some(
    (t) =>
      t.expect !== "preserve" &&
      !unit.checks.some((c) => c.expect !== "preserve" && c.value === t.value) &&
      contains(outputs, t.value),
  );
}

export function score(
  scenario: Scenario,
  results: readonly Result[],
  sensitive = sensitiveTargets([scenario]),
) {
  const report = empty();
  if (results.length !== scenario.units.length) throw new Error("Missing or extra results");
  for (const [i, unit] of scenario.units.entries()) {
    const response = results[i];
    if (!response) throw new Error("Missing result");
    validateDetection(response.detection);
    const before = validate(unit);
    const after = inspectOutput(unit, response.output);
    const name = "unit " + (i + 1);
    const outputs = outputValues(response, after);
    const retained = checkContent(report, unit.checks, before, after, outputs, name);
    check(report, "relocated", !relocated(sensitive, unit, outputs), name);
    check(report, "structure", retained && isDeepStrictEqual(before.shape, after?.shape), name);
    checkPossible(report, unit, response.detection.possible, before.fields, name);
    const metadata = [JSON.stringify(response.detection)];
    check(report, "metadata", !sensitive.some((t) => contains(metadata, t.value)), name);
  }
  return report;
}
