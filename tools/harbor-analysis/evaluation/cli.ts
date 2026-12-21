import { readFileSync } from "node:fs";
import curated from "../sample.json" with { type: "json" };
import curatedReview from "./cases/curated.review.json" with { type: "json" };
import original from "./cases/original.json" with { type: "json" };
import originalReview from "./cases/original.review.json" with { type: "json" };
import sonnet from "./cases/sonnet.json" with { type: "json" };
import sonnetReview from "./cases/sonnet.review.json" with { type: "json" };
import { evaluate, evaluationPrompt } from "./evaluate.ts";
import { report } from "./report.ts";

function read(path: string): unknown {
  return JSON.parse(readFileSync(path, "utf8"));
}

export function run(args: string[]) {
  if (!args.length)
    return report([
      { name: "Original", ...evaluate(original, originalReview) },
      { name: "Curated", ...evaluate(curated, curatedReview) },
      { name: "Sonnet 4.6", ...evaluate(sonnet, sonnetReview) },
    ]);
  const [first, second] = args;
  if (!first || !second || args.length !== 2)
    throw new Error("Usage: vp run evaluate [--prompt analysis.json | analysis.json review.json]");
  if (first === "--prompt") return evaluationPrompt(read(second));
  return report([{ name: "Candidate", ...evaluate(read(first), read(second)) }]);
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
