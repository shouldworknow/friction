import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { AnalystName } from "@friction/analysis/core";
import { Schema } from "effect";
import { ask } from "./ask.ts";
import { caseNames, isCase, prepare, type Prepared } from "./cases.ts";
import { packet, readAnswer, type Scope } from "./packet.ts";
import { checkReport, reviewReport, tallyReport } from "./report.ts";
import { readReview, type Reviewed } from "./review.ts";
import { savedReviews } from "./saved.ts";

const usage = `Usage: node evals/harbor/cli.ts <${caseNames.join("|")}> [<command>]
  Without a command, reports the saved answers and their reviews.
  ask <codex|claude> <1-5>             answers with the product, under your account
  check <answer.json>                  reports what a script can tell
  prompt <answer.json>                 asks a reviewer who reads every Record
  facts-prompt <answer.json>           asks a reviewer who gets only what is known
  review <answer.json> <review.json>   checks a review, and reports it beside the saved ones
  tally <directory>                    counts the verdicts in its numbered folders`;

const read = (path: string): unknown => JSON.parse(readFileSync(path, "utf8"));

const isRepeats = (value: string) => /^[1-5]$/.test(value);

function reviewed(prepared: Prepared, answerPath: string, reviewPath: string) {
  const candidate = readAnswer(prepared, read(answerPath));
  return { candidate, reviewed: readReview(prepared, candidate, read(reviewPath)) };
}

function tally(prepared: Prepared, dir: string) {
  const reviews: Reviewed[] = [];
  const unusable: string[] = [];
  for (const folder of readdirSync(dir).toSorted((a, b) => Number(a) - Number(b))) {
    const inFolder = (name: string) => join(dir, folder, name);
    if (existsSync(inFolder("error.txt"))) {
      unusable.push(`${folder}: ${readFileSync(inFolder("error.txt"), "utf8").trim()}`);
      continue;
    }
    try {
      const answer = reviewed(prepared, inFolder("answer.json"), inFolder("review.json"));
      reviews.push(answer.reviewed);
    } catch (error) {
      // One unusable reply shouldn't hide the others. Request it again.
      unusable.push(`${folder}: ${error instanceof Error ? error.message : "unreadable"}`);
    }
  }
  return [tallyReport(prepared, reviews), ...unusable].join("\n\n");
}

const prompt = (prepared: Prepared, path: string, scope: Scope) =>
  packet(prepared, readAnswer(prepared, read(path)), scope).prompt;

function report(prepared: Prepared, added: Parameters<typeof reviewReport>[1] = []) {
  const { reviews, outdated } = savedReviews(prepared);
  return reviewReport(prepared, [...added, ...reviews], outdated);
}

type Command = (prepared: Prepared, output: string) => string | Promise<string>;

/** What was asked for, or nothing when the arguments don't say. */
function requested([command, first, second, ...extra]: string[]): Command | undefined {
  if (command === undefined) return (prepared) => report(prepared);
  if (first === undefined || extra.length > 0) return undefined;
  if (second !== undefined) {
    if (command === "review")
      return (prepared) =>
        report(prepared, [{ label: "Answer", ...reviewed(prepared, first, second) }]);
    if (command === "ask" && Schema.is(AnalystName)(first) && isRepeats(second))
      return (prepared, output) =>
        ask(prepared, { analyst: first, repeats: Number(second) }, output);
    return undefined;
  }
  return {
    check: (prepared: Prepared) => checkReport(prepared, readAnswer(prepared, read(first))),
    prompt: (prepared: Prepared) => prompt(prepared, first, "everything"),
    "facts-prompt": (prepared: Prepared) => prompt(prepared, first, "facts"),
    tally: (prepared: Prepared) => tally(prepared, first),
  }[command];
}

export async function run([name, ...args]: string[], output: string) {
  const command = requested(args);
  if (!isCase(name) || !command) throw new Error(usage);
  return command(await prepare(name), output);
}

if (import.meta.main) {
  try {
    console.log(await run(process.argv.slice(2), join(import.meta.dirname, "output")));
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Evaluation failed");
    process.exitCode = 1;
  }
}
