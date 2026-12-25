import { Struct } from "effect";
import { parseArgs } from "node:util";
import {
  contextualSuites,
  providerSuites,
  exercisedSuites,
  holdoutSuites,
  inputsFor,
} from "./cases/suites.ts";
import { scanSessions } from "./scan.ts";
import { report } from "./report.ts";

const optionalSuites = {
  providers: providerSuites,
  exercised: exercisedSuites,
  holdout: holdoutSuites,
};

function selectSuites(options: { [Name in keyof typeof optionalSuites]?: boolean }) {
  const [selected, another] = Struct.keys(optionalSuites).filter((name) => options[name]);
  if (another) throw new Error("Select only one suite");
  return selected ? optionalSuites[selected] : contextualSuites;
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

  const lines: string[] = [];
  let exitCode = 0;
  for (const { name, cases } of selectSuites(values)) {
    const { version, results } = await scanSessions(inputsFor(cases));
    const { status, lines: details } = report(cases, results);
    lines.push(`${name} / ${version}`, ...details, "");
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
