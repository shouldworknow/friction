import { mkdirSync, mkdtempSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { analysts, analyze } from "@friction/analysis";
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

function parse([mode, ...options]: string[]) {
  const five = options.includes("--five");
  const claude = options.includes("--claude");
  const unknownOrRepeated = options.length > Number(five) + Number(claude);
  if (mode !== "--live" || unknownOrRepeated) {
    throw new Error("Usage: vp run investigate --live [--five] [--claude]");
  }
  return { count: five ? 5 : 1, analyst: claude ? "claude" : "codex" } as const;
}

export async function investigate(args: string[], output: string) {
  const { count, analyst } = parse(args);

  mkdirSync(output, { recursive: true });
  const dir = mkdtempSync(join(output, "investigation-"));
  console.log("Investigation", dir);

  const input = liveInvestigation(await collectRuns(dir, count));
  console.log(
    `Analyzing Records. To retry Analysis only, run vp run analyze --${analyst} --investigation`,
    JSON.stringify(relative(process.cwd(), dir)),
  );
  const result = await analyze(input, analysts[analyst]);
  return saveReport(dir, input, result);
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
