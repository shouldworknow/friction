import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { analyze, validateAnalysis } from "@friction/analysis";
import { harbor } from "./harbor.ts";
import { renderHarborReport } from "./report.ts";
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

  throw new Error(`Usage: vp run ${command} [--codex]`);
}

function saveJson(path: string, value: unknown) {
  writeFileSync(path, JSON.stringify(value, null, 2) + "\n");
}

export async function run(args: string[], output: string) {
  const { input, analysis, source, trace } = await loadAnalysis(args);
  const html = renderHarborReport(analysis, input, source);

  mkdirSync(output, { recursive: true });
  const dir = mkdtempSync(join(output, "harbor-"));
  const report = join(dir, "report.html");

  saveJson(join(dir, "analysis.json"), analysis);
  if (trace) saveJson(join(dir, "trace.json"), trace);
  writeFileSync(report, html);

  return report;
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
  process.exitCode = await main(process.argv.slice(2), resolve("tools/harbor-analysis/output"));
