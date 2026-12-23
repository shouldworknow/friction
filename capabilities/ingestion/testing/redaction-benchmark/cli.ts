import { parseArgs } from "node:util";
import { contextualSuites, providerSuites, inputsFor } from "./suites.ts";
import { scanSessions } from "./scan.ts";
import { report } from "./report.ts";

export async function run(args: string[]) {
  const { values } = parseArgs({
    args,
    options: {
      holdout: { type: "boolean" },
      providers: { type: "boolean" },
      check: { type: "boolean" },
    },
  });
  if (values.providers && values.holdout) throw new Error("Select only one suite");
  const suites = values.providers
    ? providerSuites
    : values.holdout
      ? [{ name: "Holdout", cases: (await import("./holdout.ts")).holdout }]
      : contextualSuites;
  const lines: string[] = [];
  let exitCode = 0;
  for (const { name, cases } of suites) {
    const { version, results } = await scanSessions(inputsFor(cases));
    const { status, lines: details } = report(cases, results);
    lines.push(name + " / " + version, ...details, "");
    if (values.check && status !== "PASS") exitCode = 1;
  }
  return { output: lines.join("\n"), exitCode };
}

async function main(args: string[]) {
  try {
    const { output, exitCode } = await run(args);
    console.log(output);
    return exitCode;
  } catch {
    // Scanner and validation errors can contain the original values.
    console.error("Benchmark failed. Check arguments and the local Kingfisher installation.");
    return 2;
  }
}
if (import.meta.main) process.exitCode = await main(process.argv.slice(2));
