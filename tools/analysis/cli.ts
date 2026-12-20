import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { analyzeWithCodex, validateAnalysis } from "@friction/analysis";
import { harbor } from "./harbor.ts";
import { renderReport } from "./report.ts";
import sample from "./sample.json" with { type: "json" };

async function prepare(args: string[]) {
  if (args.length === 0)
    return {
      analysis: validateAnalysis(sample, harbor.records),
      source: "Saved analysis",
      trace: undefined,
    };
  if (args.length === 1 && args[0] === "--codex")
    return { ...(await analyzeWithCodex(harbor)), source: "Codex CLI" };
  throw new Error("Usage: vp run analyze [--codex]");
}

export async function run(args: string[], output: string) {
  const { analysis, source, trace } = await prepare(args);
  const html = renderReport(analysis, harbor, source);
  mkdirSync(output, { recursive: true });
  const dir = mkdtempSync(join(output, "harbor-"));
  const report = join(dir, "report.html");
  function save(name: string, value: unknown) {
    writeFileSync(join(dir, name), JSON.stringify(value, null, 2) + "\n");
  }
  save("analysis.json", analysis);
  if (trace) save("trace.json", trace);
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
  process.exitCode = await main(process.argv.slice(2), resolve("tools/analysis/output"));
