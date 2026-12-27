import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { compareSessions } from "@friction/analysis";
import { AnalystName } from "@friction/analysis/core";
import { Effect, Result, Schema } from "effect";
import { cases, prepare, type ChangeCase } from "./cases.ts";
import { departures } from "./score.ts";

const usage = `Usage: node evals/change/evaluate.ts <codex|claude> <1-5> [${cases.map(({ id }) => id).join("|")}]`;

function plan([analyst, repeats = "", only, ...extra]: string[]) {
  const selection = cases.filter(({ id }) => only === undefined || id === only);
  if (
    !Schema.is(AnalystName)(analyst) ||
    !/^[1-5]$/.test(repeats) ||
    selection.length === 0 ||
    extra.length > 0
  )
    throw new Error(usage);
  return { analyst, repeats: Number(repeats), selection };
}

async function trial(example: ChangeCase, analyst: AnalystName, file: string) {
  const prepared = prepare(example);
  const started = Date.now();
  const outcome = await Effect.runPromise(
    Effect.result(
      compareSessions(prepared.sessions, {
        ...prepared.checked,
        analyst,
        agentHome: undefined,
        hidden: [],
      }),
    ),
  );
  const seconds = Math.round((Date.now() - started) / 1000);
  // How often an answer breaks the rules of a Comparison is itself a result.
  const result = Result.isSuccess(outcome)
    ? { departures: departures(example, prepared, outcome.success), comparison: outcome.success }
    : { departures: [`No answer: ${outcome.failure["_tag"]}`] };
  writeFileSync(file, `${JSON.stringify({ seconds, ...result }, null, 2)}\n`);
  return { id: example.id, seconds, departures: result.departures };
}

/** Has the analyst answer every case, and says where its answers depart from what is known. */
export async function evaluate(args: string[], output: string) {
  const { analyst, repeats, selection } = plan(args);
  mkdirSync(output, { recursive: true });
  const dir = mkdtempSync(join(output, "run-"));
  const trials = selection.flatMap((example) =>
    Array.from({ length: repeats }, (_, index) =>
      trial(example, analyst, join(dir, `${example.id}-${index + 1}.json`)),
    ),
  );
  return { dir, trials: await Promise.all(trials) };
}

if (import.meta.main) {
  try {
    const { dir, trials } = await evaluate(
      process.argv.slice(2),
      join(import.meta.dirname, "output"),
    );
    console.log(dir);
    for (const { id, seconds, departures: found } of trials)
      console.log(
        [`${id} (${seconds}s)`, ...(found.length ? found : ["As expected"])].join("\n  "),
      );
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Evaluation failed");
    process.exitCode = 1;
  }
}
