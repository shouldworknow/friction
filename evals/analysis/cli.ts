import { readFileSync } from "node:fs";
import curated from "@friction/harbor/sample.json" with { type: "json" };
import curatedReview from "./cases/curated.review.json" with { type: "json" };
import original from "./cases/original.json" with { type: "json" };
import originalReview from "./cases/original.review.json" with { type: "json" };
import sonnet from "./cases/sonnet.json" with { type: "json" };
import sonnetReview from "./cases/sonnet.review.json" with { type: "json" };
import { evaluate } from "./evaluate.ts";
import { report } from "./report.ts";
import { evaluationPrompt } from "./review.ts";

function read(path: string): unknown {
  return JSON.parse(readFileSync(path, "utf8"));
}

const saved = {
  original: () => ({ name: "Original", ...evaluate(original, originalReview) }),
  curated: () => ({ name: "Curated", ...evaluate(curated, curatedReview) }),
  sonnet: () => ({ name: "Sonnet 4.6", ...evaluate(sonnet, sonnetReview) }),
};

function candidate(analysis: string, review: string) {
  return { name: "Candidate", ...evaluate(read(analysis), read(review)) };
}

function usage(): never {
  throw new Error(
    "Usage: vp run evaluate [--prompt analysis.json | [--against original|curated|sonnet] analysis.json review.json]",
  );
}

function compare([, name, analysis, review]: string[]) {
  if (!analysis || !review) usage();
  if (name !== "original" && name !== "curated" && name !== "sonnet") usage();
  return report([saved[name](), candidate(analysis, review)]);
}

export function run(args: string[]) {
  if (!args.length) return report([saved.original(), saved.curated(), saved.sonnet()]);
  const [first, second] = args;
  if (first === "--against" && args.length === 4) return compare(args);
  if (args.length !== 2 || !first || !second || first === "--against") usage();
  if (first === "--prompt") return evaluationPrompt(read(second));
  return report([candidate(first, second)]);
}

export function main(args: string[]) {
  try {
    console.log(run(args));
    return 0;
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Evaluation failed");
    return 1;
  }
}
if (import.meta.main) process.exitCode = main(process.argv.slice(2));
