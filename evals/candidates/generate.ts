import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { analyze } from "@friction/analysis";
import { harbor } from "@friction/harbor/analysis";
import { liveComparison } from "@friction/harbor/live-comparison";
import { runClaude } from "./claude.ts";
import { cases, type Experiment } from "../comparison/cases.ts";
import { directory } from "../comparison/experiments.ts";

const usage = "Usage: node evals/candidates/generate.ts analysis|itemized|project-count [1-5]";

function comparison(name: Experiment) {
  const { baseline, change, intent } = cases[name];
  const context = { change, intent, finding: undefined };
  return liveComparison(directory(baseline), directory(name), context);
}

function plan(args: string[]) {
  const [name, count = "1", ...extra] = args;
  if (extra.length || !/^[1-5]$/.test(count)) throw new Error(usage);
  if (name === "analysis") return { input: harbor, count: Number(count) };
  if (name === "itemized" || name === "project-count")
    return { input: comparison(name), count: Number(count) };
  throw new Error(usage);
}

async function candidate(input: ReturnType<typeof plan>["input"], dir: string) {
  mkdirSync(dir);
  const save = (file: string, value: unknown) =>
    writeFileSync(join(dir, file), `${JSON.stringify(value, null, 2)}\n`);
  try {
    const { analysis, trace } = await analyze(input, runClaude);
    save("analysis.json", analysis);
    save("trace.json", trace);
    if (input.kind === "live-comparison") save("comparison.json", input.manifest);
    return [];
  } catch (error) {
    // How often the analyst's answer fails validation is itself a result.
    const message = error instanceof Error ? error.message : "Failed";
    writeFileSync(join(dir, "error.txt"), message);
    return [message];
  }
}

export async function generate(args: string[], output: string) {
  const { input, count } = plan(args);
  mkdirSync(output, { recursive: true });
  const dir = mkdtempSync(join(output, "candidates-"));
  const failures = await Promise.all(
    Array.from({ length: count }, (_, i) => candidate(input, join(dir, String(i + 1)))),
  );
  return { dir, failures: failures.flat(), count };
}

if (import.meta.main) {
  try {
    const { dir, failures, count } = await generate(
      process.argv.slice(2),
      join(import.meta.dirname, "output"),
    );
    console.log(dir);
    for (const failure of new Set(failures)) console.error("Failed:", failure);
    // Nothing to review usually means the setup is broken, not the analyst.
    if (failures.length === count) process.exitCode = 1;
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Generation failed");
    process.exitCode = 1;
  }
}
