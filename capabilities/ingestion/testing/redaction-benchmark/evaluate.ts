import { isDeepStrictEqual } from "node:util";
import { inspect, validate } from "./inspect.ts";
import type { Scenario, Target, Unit } from "./cases/cases.ts";

type Location = { at: string; start: number; end: number; reason: string };
export type Result = {
  output: string;
  detection: { possible: readonly Location[]; metadata: readonly unknown[] };
};

type Metric =
  | "structure"
  | "relocated"
  | "metadata"
  | "missed"
  | "unnecessary"
  | "credentials"
  | "personal"
  | "preservation";
type Check = { metric: Metric; passed: boolean; location: string };

export function score(
  scenario: Scenario,
  results: readonly Result[],
  sensitive = sensitiveTargets([scenario]),
) {
  if (results.length !== scenario.units.length) throw new Error("Missing or extra results");
  const checks = scenario.units.flatMap((unit, index) => {
    const result = results[index];
    if (!result) throw new Error("Missing result");
    return checkUnit(`unit ${index + 1}`, unit, result, sensitive);
  });
  return summarize(checks);
}

export function sensitiveTargets(cases: Scenario[]) {
  return cases.flatMap(({ units }) => units.flatMap(({ checks }) => checks.filter(isSensitive)));
}

function isSensitive(target: Target) {
  return target.expect !== "preserve";
}

function summarize(checks: Check[]) {
  function tally(metric: Metric) {
    const measured = checks.filter((check) => check.metric === metric);
    return { failed: measured.filter(({ passed }) => !passed).length, total: measured.length };
  }
  return {
    structure: tally("structure"),
    relocated: tally("relocated"),
    metadata: tally("metadata"),
    missed: tally("missed"),
    unnecessary: tally("unnecessary"),
    credentials: tally("credentials"),
    personal: tally("personal"),
    preservation: tally("preservation"),
    failures: checks
      .filter(({ passed }) => !passed)
      .map(({ location, metric }) => `${location}: ${metric}`),
  };
}

function checkUnit(name: string, unit: Unit, result: Result, sensitive: Target[]): Check[] {
  validateDetection(result.detection);
  const before = validate(unit);
  const after = inspectOutput(unit, result.output);
  const visible = [result.output, ...(after?.fields.values() ?? [])];
  const metadata = [JSON.stringify(result.detection)];

  const isIntact =
    isDeepStrictEqual(before.shape, after?.shape) &&
    unit.checks.every((target) => !target.required || isRetained(target, before, after));
  const ownValues = new Set(unit.checks.filter(isSensitive).map(({ value }) => value));
  const foreign = sensitive.filter(({ value }) => !ownValues.has(value));

  return [
    ...unit.checks.map((target, index) => ({
      location: `${name}, check ${index + 1}`,
      ...checkTarget(target, before, after, visible),
    })),
    { metric: "relocated", location: name, passed: !containsAny(visible, foreign) },
    { metric: "structure", location: name, passed: isIntact },
    ...checkPossible(name, unit, before, result.detection.possible),
    { metric: "metadata", location: name, passed: !containsAny(metadata, sensitive) },
  ];
}

function validateDetection(detection: Result["detection"] | undefined) {
  if (!Array.isArray(detection?.possible) || !Array.isArray(detection.metadata))
    throw new Error("Incomplete detection");
}

type Inspection = ReturnType<typeof inspect>;

function inspectOutput(unit: Unit, output: string): Inspection | undefined {
  try {
    return inspect(unit, output);
  } catch {
    return undefined;
  }
}

function checkTarget(
  target: Target,
  before: Inspection,
  after: Inspection | undefined,
  visible: string[],
): Pick<Check, "metric" | "passed"> {
  if (!isSensitive(target))
    return { metric: "preservation", passed: isRetained(target, before, after) };
  return {
    metric: target.category ? "personal" : "credentials",
    passed: !containsAny(visible, [target]),
  };
}

function isRetained({ at = "", value }: Target, before: Inspection, after?: Inspection) {
  const output = after?.fields.get(at);
  const isWholeField = before.fields.get(at) === value;
  return isWholeField ? output === value : (output?.includes(value) ?? false);
}

function containsAny(texts: string[], targets: Target[]) {
  return targets.some(({ value }) => {
    const escaped = JSON.stringify(value).slice(1, -1);
    return texts.some((text) => text.includes(value) || text.includes(escaped));
  });
}

/** Pairs each possible credential that was expected with its own detection. */
function checkPossible(
  name: string,
  unit: Unit,
  { fields }: Inspection,
  detected: readonly Location[],
): Check[] {
  const paired = new Set<number>();
  function findDetection({ at = "", value }: Target) {
    const start = fields.get(at)?.indexOf(value);
    return detected.findIndex(
      (found, index) =>
        !paired.has(index) &&
        found.at === at &&
        found.start === start &&
        found.end === found.start + value.length,
    );
  }

  const checks: Check[] = [];
  for (const [index, target] of unit.checks.entries()) {
    if (target.expect !== "flag") continue;
    const detection = findDetection(target);
    const passed = detection >= 0;
    if (passed) paired.add(detection);
    checks.push({ metric: "missed", location: `${name}, check ${index + 1}`, passed });
  }
  for (const index of detected.keys()) {
    const location = `${name}, possible credential ${index + 1}`;
    checks.push({ metric: "unnecessary", location, passed: paired.has(index) });
  }
  return checks;
}
