import { mkdirSync, mkdtempSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { analyze } from "@friction/analysis";
import { saveReport } from "../analysis/report/report.ts";
import { liveInvestigation } from "../analysis/live.ts";
import { collect } from "./run.ts";

async function collectRuns(dir: string, count: 1 | 5) {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  process.once("SIGINT", cancel);
  process.once("SIGTERM", cancel);
  try {
    return await collect(dir, count, controller.signal);
  } finally {
    process.off("SIGINT", cancel);
    process.off("SIGTERM", cancel);
  }
}

export async function investigate(args: string[], output: string) {
  if (args[0] !== "--live" || args.length > 2 || (args.length === 2 && args[1] !== "--five")) {
    throw new Error("Usage: vp run investigate --live [--five]");
  }

  mkdirSync(output, { recursive: true });
  const dir = mkdtempSync(join(output, "investigation-"));
  console.log("Investigation", dir);

  const input = liveInvestigation(await collectRuns(dir, args[1] === "--five" ? 5 : 1));
  console.log(
    "Analyzing Records. To retry Analysis only, run vp run analyze --codex --investigation",
    JSON.stringify(relative(process.cwd(), dir)),
  );
  const result = await analyze(input);
  return saveReport(dir, input, { ...result, source: "Codex CLI" });
}

if (import.meta.main) {
  try {
    const report = await investigate(process.argv.slice(2), resolve("examples/harbor/output"));
    console.log(pathToFileURL(report).href);
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Investigation failed");
    process.exitCode = 1;
  }
}
