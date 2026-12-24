import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import {
  cases,
  manifest,
  savedComparison,
  misleadingComparison,
  type Experiment,
} from "./cases.ts";
import itemizedReview from "./cases/itemized.review.json" with { type: "json" };
import projectCountReview from "./cases/project-count.review.json" with { type: "json" };
import misleadingReview from "./cases/overclaim.review.json" with { type: "json" };
import { report } from "./report.ts";
import { evaluate, packet } from "./evaluate.ts";

function read(path: string): unknown {
  return JSON.parse(readFileSync(path, "utf8"));
}

function loadCandidate(name: Experiment, dir: string) {
  if (!isDeepStrictEqual(read(join(dir, "comparison.json")), manifest(name))) {
    throw new Error(`The Investigations or developer context do not match ${name}`);
  }

  return packet(name, read(join(dir, "analysis.json")));
}

function usage(): never {
  throw new Error(
    "Usage: node evals/comparison/cli.ts itemized|project-count [--command | --prompt <directory> | <directory> <review.json>]",
  );
}

function savedResult(name: Experiment) {
  const review = name === "itemized" ? itemizedReview : projectCountReview;
  return { label: "Saved", ...evaluate(packet(name, savedComparison(name)), review) };
}

function savedReport(name: Experiment) {
  const saved = savedResult(name);
  if (name === "itemized") return report(saved);

  return report(saved, {
    label: "Overclaim",
    ...evaluate(packet(name, misleadingComparison()), misleadingReview),
  });
}

function comparisonCommand(name: Experiment) {
  const { baseline, change, intent } = cases[name];
  const root = "examples/harbor/records/";

  return [
    "vp run compare --codex",
    `--baseline ${root}${baseline}`,
    `--after ${root}${name}`,
    `--change '${change}'`,
    `--intent '${intent}'`,
  ].join(" ");
}

export function run(args: string[]) {
  const [name, first, second] = args;
  if (name !== "itemized" && name !== "project-count") usage();

  if (args.length === 1) return savedReport(name);
  if (args.length === 2 && first === "--command") return comparisonCommand(name);

  if (args.length !== 3 || !first || !second) usage();
  if (first === "--prompt") return loadCandidate(name, second).prompt;

  const input = loadCandidate(name, first);
  const review = read(second);
  const result = evaluate(input, review);

  return report(savedResult(name), { label: "Candidate", ...result });
}

if (import.meta.main) {
  try {
    console.log(run(process.argv.slice(2)));
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Evaluation failed");
    process.exitCode = 1;
  }
}
