import { assess } from "./assessment.ts";
import { cases } from "./cases.ts";
import { conditions, type Condition } from "./conditions.ts";
import { readRepeats, readResult } from "./results.ts";

type Row = ReturnType<typeof assess>["rows"][number];

const dimensions = ["discovery", "accuracy", "support", "significance", "usefulness"] as const;

export function summarize(rows: readonly Row[]) {
  return conditions.map((condition) =>
    summarizeCondition(
      condition,
      rows.filter((row) => row.condition === condition),
    ),
  );
}

function summarizeCondition(condition: Condition, rows: readonly Row[]) {
  const count = (matches: (row: Row) => boolean) => rows.filter(matches).length;
  const strong = (dimension: (typeof dimensions)[number]) =>
    count((row) => row[dimension] === "strong");
  const total = (measure: (row: Row) => number) => rows.reduce((sum, row) => sum + measure(row), 0);
  const mean = (measure: (row: Row) => number) => total(measure) / rows.length;

  return {
    condition,
    answers: rows.length,
    discovery: strong("discovery"),
    accuracy: strong("accuracy"),
    support: strong("support"),
    significance: strong("significance"),
    usefulness: strong("usefulness"),
    preferred: count((row) => row.preferred),
    uncited: count((row) => row.valid === 0),
    unknown: count((row) => row.unknown.length > 0),
    tools: total((row) => row.tools),
    meanSeconds: Math.round(mean((row) => row.elapsedMs) / 100) / 10,
    meanInput: Math.round(mean((row) => row.input_tokens)),
    meanOutput: Math.round(mean((row) => row.output_tokens)),
  };
}

function assessCase(dir: string, caseId: string) {
  const read = (part: string) => readResult(dir, `${caseId}-${part}`);
  return assess(read("blind"), read("key"), read("review"));
}

export function readSuite(dir: string) {
  const repeats = readRepeats(dir);
  const packetIds = new Set<string>();
  return cases.flatMap(({ id: caseId }) => {
    const { id, rows } = assessCase(dir, caseId);
    if (rows.length !== repeats * conditions.length) {
      throw new Error(`Incorrect number of repetitions for ${caseId}`);
    }
    if (packetIds.has(id)) throw new Error(`Duplicate packet for ${caseId}`);
    packetIds.add(id);
    return rows;
  });
}

function printSuite(dir: string) {
  const summary = summarize(readSuite(dir));
  console.log("Strong judgments by dimension. Preferences include ties.");
  console.table(summary);
}

function printCase(dir: string, caseId: string) {
  const { rows } = assessCase(dir, caseId);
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
}

if (import.meta.main) {
  const [dir, name] = process.argv.slice(2);
  const isKnown = name === "--all" || cases.some(({ id }) => id === name);
  if (!dir || !name || !isKnown) {
    throw new Error("Usage: node evals/investigation/report.ts <run-directory> <case|--all>");
  }
  if (name === "--all") printSuite(dir);
  else printCase(dir, name);
}
