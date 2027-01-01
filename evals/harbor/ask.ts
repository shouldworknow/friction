import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { analyzeSessions, compareSessions } from "@friction/analysis";
import type { AnalystName } from "@friction/analysis/core";
import { Effect, Result } from "effect";
import type { Prepared } from "./cases.ts";

/** What a developer would get from the product for the case's sessions. */
const answering = Effect.fn(function* ({ goal, runs, compares }: Prepared, analyst: AnalystName) {
  const request = { analyst, agentHome: undefined, hidden: [] };
  if (compares)
    return {
      comparison: yield* compareSessions(compares.sides, { ...compares.checked, ...request }),
    };
  const sessions = runs.map(({ session }) => session);
  return { findings: yield* analyzeSessions(sessions, { question: goal, ...request }) };
});

async function trial(prepared: Prepared, analyst: AnalystName, dir: string) {
  mkdirSync(dir);
  const outcome = await Effect.runPromise(Effect.result(answering(prepared, analyst)));
  if (Result.isFailure(outcome)) {
    // How often an answer breaks the product's rules is itself a result.
    writeFileSync(join(dir, "error.txt"), `No answer: ${JSON.stringify(outcome.failure)}\n`);
    return undefined;
  }

  const path = join(dir, "answer.json");
  writeFileSync(path, `${JSON.stringify(outcome.success, null, 2)}\n`);
  return path;
}

/**
 * Has the product answer a case several times, each in a numbered folder. A folder without an
 * answer says why. Fails only when none has one.
 */
export async function ask(
  prepared: Prepared,
  { analyst, repeats }: { analyst: AnalystName; repeats: number },
  output: string,
) {
  mkdirSync(output, { recursive: true });
  const dir = mkdtempSync(join(output, `${prepared.name}-`));
  const trials = Array.from({ length: repeats }, (_, index) =>
    trial(prepared, analyst, join(dir, String(index + 1))),
  );
  const answers = (await Promise.all(trials)).filter((path) => path !== undefined);
  if (answers.length === 0) throw new Error(`No answers. ${dir} says why.`);
  return [`${answers.length} of ${repeats} answered in ${dir}`, ...answers].join("\n");
}
