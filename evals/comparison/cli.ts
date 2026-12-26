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
import { checkPrompt, tally } from "./checks.ts";
import { reviewCitations } from "./citations.ts";
import { renderCitations, report } from "./report.ts";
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
    "Usage: node evals/comparison/cli.ts itemized|project-count [--command | --prompt <directory> | --citations <directory> | --checks <directory> | --verdicts <candidates> | <directory> <review.json>]",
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

function candidateReport(name: Experiment, dir: string, reviewPath: string) {
  const input = loadCandidate(name, dir);
  const result = evaluate(input, read(reviewPath));
  return report(savedResult(name), { label: "Candidate", ...result });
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

// What can be asked about one directory, by option.
const requests: Record<string, (name: Experiment, path: string) => string> = {
  "--prompt": (name, dir) => loadCandidate(name, dir).prompt,
  "--citations": (name, dir) =>
    renderCitations({ label: "Candidate", citations: reviewCitations(loadCandidate(name, dir)) }),
  "--checks": (name, dir) => checkPrompt(name, loadCandidate(name, dir).claims),
  "--verdicts": (name, candidates) => tally(name, candidates, (dir) => loadCandidate(name, dir)),
};

export function run(args: string[]) {
  const [name, ...options] = args;
  if (name !== "itemized" && name !== "project-count") usage();
  if (!options.length) return savedReport(name);

  const [first, second, ...rest] = options;
  if (first === "--command" && !second) return comparisonCommand(name);
  if (!first || !second || rest.length) usage();

  const request = requests[first] ?? ((_, review) => candidateReport(name, first, review));
  return request(name, second);
}

if (import.meta.main) {
  try {
    console.log(run(process.argv.slice(2)));
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Evaluation failed");
    process.exitCode = 1;
  }
}
