import { assess } from "./assessment.ts";
import { cases } from "../cases/cases.ts";
import { conditions, type Condition } from "../conditions.ts";
import { readRepeats, readResult } from "../results.ts";

type Assessment = ReturnType<typeof assess>;
type Row = Assessment["rows"][number];
type Timeout = Assessment["timeouts"][number];

const dimensions = ["discovery", "accuracy", "support", "significance", "usefulness"] as const;

export function summarize(rows: readonly Row[], timeouts: readonly Timeout[] = []) {
  return conditions.map((condition) =>
    summarizeCondition(
      condition,
      rows.filter((row) => row.condition === condition),
      timeouts.filter((timeout) => timeout.condition === condition),
    ),
  );
}

function summarizeCondition(
  condition: Condition,
  rows: readonly Row[],
  timeouts: readonly Timeout[],
) {
  const count = (matches: (row: Row) => boolean) => rows.filter(matches).length;
  const strong = (dimension: (typeof dimensions)[number]) =>
    count((row) => row[dimension] === "strong");
  const inspected = rows.flatMap((row) => ("tools" in row ? row : []));
  const { tools, ...tokens } = effort(inspected, condition);

  return {
    condition,
    answers: rows.length,
    timedOut: timeouts.length,
    discovery: strong("discovery"),
    accuracy: strong("accuracy"),
    support: strong("support"),
    significance: strong("significance"),
    usefulness: strong("usefulness"),
    preferred: count((row) => row.preferred),
    ...checklistTotals(rows),
    uncited: count((row) => row.valid === 0),
    unknown: count((row) => row.unknown.length > 0),
    tools,
    meanSeconds: mean(rows, (row) => row.elapsedMs, inSeconds),
    ...tokens,
  };
}

const inSeconds = (milliseconds: number) => Math.round(milliseconds / 100) / 10;

const total = <Counted>(rows: readonly Counted[], measure: (row: Counted) => number) =>
  rows.reduce((sum, row) => sum + measure(row), 0);

/** Blank without rows, such as when every trial of a condition timed out. */
function mean<Counted>(
  rows: readonly Counted[],
  measure: (row: Counted) => number,
  round = Math.round,
) {
  return rows.length === 0 ? "" : round(total(rows, measure) / rows.length);
}

type Inspected = Extract<Row, { tools: number }>;

// Blank for the analyze condition, whose tool calls and tokens the evaluation cannot see.
function effort(rows: readonly Inspected[], condition: Condition) {
  if (condition === "analyze") return { tools: "", meanInput: "", meanOutput: "" };
  return {
    tools: total(rows, (row) => row.tools),
    meanInput: mean(rows, (row) => row.input_tokens),
    meanOutput: mean(rows, (row) => row.output_tokens),
  };
}

function checklistTotals(rows: readonly Row[]) {
  const results = rows.flatMap(({ checklist }) => checklist ?? []);
  if (!results.length) return { factsStated: "", sourcesCited: "" };
  const count = (measure: "stated" | "facts" | "cited" | "sources") =>
    total(results, (result) => result[measure]);
  return {
    factsStated: `${count("stated")}/${count("facts")}`,
    sourcesCited: `${count("cited")}/${count("sources")}`,
  };
}

function assessCase(dir: string, caseId: string) {
  const read = (part: string) => readResult(dir, `${caseId}-${part}`);
  return assess(read("blind"), read("key"), read("review"));
}

export function readSuite(dir: string) {
  const repeats = readRepeats(dir);
  const packetIds = new Set<string>();
  const assessments = cases.map(({ id: caseId }) => {
    const { id, rows, timeouts } = assessCase(dir, caseId);
    if (rows.length + timeouts.length !== repeats * conditions.length) {
      throw new Error(`Incorrect number of repetitions for ${caseId}`);
    }
    if (packetIds.has(id)) throw new Error(`Duplicate packet for ${caseId}`);
    packetIds.add(id);
    return { rows, timeouts };
  });
  return {
    rows: assessments.flatMap(({ rows }) => rows),
    timeouts: assessments.flatMap(({ timeouts }) => timeouts),
  };
}

function printSuite(dir: string) {
  const { rows, timeouts } = readSuite(dir);
  console.log("Strong judgments by dimension. Preferences include ties.");
  console.table(summarize(rows, timeouts));
}

function printCase(dir: string, caseId: string) {
  const { rows, timeouts } = assessCase(dir, caseId);
  console.table(rows, ["label", "condition", ...dimensions, "preferred"]);
  console.table(rows, [
    "label",
    "valid",
    "unknown",
    "tools",
    "reads",
    "elapsedMs",
    "input_tokens",
    "cached_input_tokens",
    "output_tokens",
  ]);
  printChecklists(rows);
  if (timeouts.length) {
    console.log("Trials that reached the time limit without an answer.");
    console.table(timeouts);
  }
}

function printChecklists(rows: readonly Row[]) {
  const checked = rows.flatMap((row) => {
    const { label, condition, checklist } = row;
    if (!checklist) return [];
    return { label, condition, ...checklistTotals([row]), missed: checklist.missed.join("; ") };
  });
  if (!checked.length) return;
  console.log(
    "Checklist facts stated and Sources cited. A stated value is not proof of a correct claim.",
  );
  console.table(checked);
}

if (import.meta.main) {
  const [dir, name] = process.argv.slice(2);
  const isKnown = name === "--all" || cases.some(({ id }) => id === name);
  if (!dir || !name || !isKnown) {
    throw new Error(
      "Usage: node evals/investigation/review/report.ts <run-directory> <case|--all>",
    );
  }
  if (name === "--all") printSuite(dir);
  else printCase(dir, name);
}
