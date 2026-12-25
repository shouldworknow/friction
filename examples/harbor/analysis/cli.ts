import { mkdirSync, mkdtempSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { analysts, analyze, validateAnalysis } from "@friction/analysis";
import { loadCompleted } from "../execution/records.ts";
import { liveInvestigation } from "./live.ts";
import { liveComparison } from "./live-comparison.ts";
import { harbor } from "./harbor.ts";
import { saveReport } from "./report/report.ts";
import sample from "./sample.json" with { type: "json" };
import { harborComparison } from "./comparison.ts";
import comparisonSample from "./comparison.sample.json" with { type: "json" };

const analyzeUsage = "Usage: vp run analyze [--codex|--claude [--investigation <directory>]]";
const compareUsage =
  "Usage: vp run compare [--codex|--claude] or vp run compare --codex|--claude --baseline <directory> --after <directory> --change <text> [--intent <text>] [--finding <text>]";

export async function run(args: string[], output: string) {
  const [command, ...options] = args;
  return command === "compare" ? runCompare(options, output) : runAnalyze(args, output);
}

async function runAnalyze([mode, ...options]: string[], output: string) {
  if (mode === undefined) {
    const analysis = validateAnalysis(sample, harbor.records);
    return saveReport(createReportDir(output), harbor, { analysis, source: "Saved analysis" });
  }
  const analyst = chosenAnalyst(mode, analyzeUsage);

  if (options.length === 0) {
    const result = await analyze(harbor, analyst);
    return saveReport(createReportDir(output), harbor, result);
  }

  const investigation = investigationDir(options);
  const input = liveInvestigation(loadCompleted(investigation));
  const result = await analyze(input, analyst);
  const dir = mkdtempSync(join(investigation, "analysis-"));
  return saveReport(dir, input, result);
}

async function runCompare([mode, ...options]: string[], output: string) {
  if (mode === undefined) {
    const analysis = validateAnalysis(comparisonSample, harborComparison.records);
    const report = { analysis, source: "Saved comparison" };
    return saveReport(createReportDir(output), harborComparison, report);
  }
  const analyst = chosenAnalyst(mode, compareUsage);

  const input = options.length === 0 ? harborComparison : loadComparison(options);
  const result = await analyze(input, analyst);
  return saveReport(createReportDir(output), input, result);
}

function chosenAnalyst(mode: string, usage: string) {
  if (mode === "--codex") return analysts.codex;
  if (mode === "--claude") return analysts.claude;
  throw new Error(usage);
}

function createReportDir(output: string) {
  mkdirSync(output, { recursive: true });
  return mkdtempSync(join(output, "harbor-"));
}

function investigationDir([flag, dir, ...extra]: string[]) {
  if (flag !== "--investigation" || !dir || extra.length) throw new Error(analyzeUsage);
  return dir;
}

function loadComparison(args: string[]) {
  const text = { type: "string", multiple: true } as const;
  const { values } = parseArgs({
    args,
    options: { baseline: text, after: text, change: text, intent: text, finding: text },
  });

  return liveComparison(required(values.baseline), required(values.after), {
    change: required(values.change),
    intent: optional(values.intent),
    finding: optional(values.finding),
  });
}

function required(values: string[] | undefined) {
  const [value, ...repeated] = values ?? [];
  if (!value?.trim() || repeated.length) throw new Error(compareUsage);
  return value;
}

function optional(values: string[] | undefined) {
  return values && required(values);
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
