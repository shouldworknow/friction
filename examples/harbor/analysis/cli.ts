import { mkdirSync, mkdtempSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { analyze, validateAnalysis } from "@friction/analysis";
import { loadCompleted } from "../execution/records.ts";
import { liveInvestigation } from "./live.ts";
import { harbor } from "./harbor.ts";
import { saveReport } from "./report.ts";
import sample from "./sample.json" with { type: "json" };
import { harborComparison } from "./comparison.ts";
import comparisonSample from "./comparison.sample.json" with { type: "json" };

const experiments = {
  analyze: { input: harbor, saved: sample, source: "Saved analysis" },
  compare: { input: harborComparison, saved: comparisonSample, source: "Saved comparison" },
};

async function loadAnalysis(args: string[]) {
  const command = args[0] === "compare" ? "compare" : "analyze";
  const options = command === "compare" ? args.slice(1) : args;
  const { input, saved, source } = experiments[command];

  if (options.length === 0) {
    const analysis = validateAnalysis(saved, input.records);
    return { input, analysis, source, trace: undefined };
  }

  if (options.length === 1 && options[0] === "--codex") {
    const result = await analyze(input);
    return { input, ...result, source: "Codex CLI" };
  }

  if (command === "compare") throw new Error("Usage: vp run compare [--codex]");
  throw new Error("Usage: vp run analyze [--codex [--investigation <directory>]]");
}

export async function run(args: string[], output: string) {
  if (args.length === 3 && args[0] === "--codex" && args[1] === "--investigation" && args[2]) {
    const input = liveInvestigation(loadCompleted(args[2]));
    const { analysis, trace } = await analyze(input);
    const dir = mkdtempSync(join(args[2], "analysis-"));
    return saveReport(dir, input, analysis, "Codex CLI", trace);
  }

  const { input, analysis, source, trace } = await loadAnalysis(args);
  mkdirSync(output, { recursive: true });
  const dir = mkdtempSync(join(output, "harbor-"));
  return saveReport(dir, input, analysis, source, trace);
}

export async function main(args: string[], output: string) {
  try {
    const report = await run(args, output);
    console.log(pathToFileURL(report).href);
    return 0;
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Analysis failed");
    return 1;
  }
}

if (import.meta.main)
  process.exitCode = await main(process.argv.slice(2), resolve("examples/harbor/output"));
