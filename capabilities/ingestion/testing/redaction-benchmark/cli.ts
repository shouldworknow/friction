import { parseArgs } from "node:util";
import { contextualSuites, providerSuites, inputsFor } from "./suites.ts";
import { scanSessions } from "./scan.ts";
import { report } from "./report.ts";

async function selectSuites({
  providers,
  exercised,
  holdout,
}: {
  providers?: boolean;
  exercised?: boolean;
  holdout?: boolean;
}) {
  if ([providers, exercised, holdout].filter(Boolean).length > 1)
    throw new Error("Select only one suite");
  if (providers) return providerSuites;
  if (exercised) {
    const previous = await import("./exercised.ts");
    return [
      { name: "Previously exercised", cases: previous.exercised },
      { name: "Previously exercised (extended)", cases: previous.extended },
    ];
  }
  if (holdout) return [{ name: "Holdout", cases: (await import("./holdout.ts")).holdout }];
  return contextualSuites;
}

export async function run(args: string[]) {
  const { values } = parseArgs({
    args,
    options: {
      holdout: { type: "boolean" },
      providers: { type: "boolean" },
      exercised: { type: "boolean" },
      check: { type: "boolean" },
    },
  });
  const suites = await selectSuites(values);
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
