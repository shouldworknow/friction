import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { cases, type InvestigationCase } from "./cases.ts";
import { investigate, model } from "./codex.ts";
import { conditions } from "./conditions.ts";
import { saveResult, trialName } from "./results.ts";
import { openWorkspace, type Workspace } from "./workspace.ts";

export function plan(args: string[]) {
  const { values } = parseArgs({
    args,
    options: { live: { type: "string" }, case: { type: "string" } },
  });
  const selection = cases.filter(({ id }) => values.case === undefined || id === values.case);
  const hasValidRepeats = values.live === undefined || /^[123]$/.test(values.live);
  if (!selection.length || !hasValidRepeats) {
    throw new Error("Usage: node evals/investigation/cli.ts [--case <id>] [--live 1|2|3]");
  }
  return { selection, repeats: Number(values.live ?? 0) };
}

function printEvidence({ id, transcripts }: InvestigationCase, { records }: Workspace) {
  console.log(id, transcripts.length, "Sources,", records.length, "Records");
}

async function checkCases(selection: readonly InvestigationCase[]) {
  for (const example of selection) {
    await using workspace = await openWorkspace(example.transcripts);
    printEvidence(example, workspace);
  }
}

export async function runLive(
  selection: readonly InvestigationCase[],
  repeats: number,
  root: string,
) {
  const dir = startRun(selection, repeats, root);
  for (const example of selection) {
    await using workspace = await openWorkspace(example.transcripts);
    printEvidence(example, workspace);
    await runCase(example, workspace, repeats, dir);
  }
  return dir;
}

function startRun(selection: readonly InvestigationCase[], repeats: number, root: string) {
  mkdirSync(root, { recursive: true });
  const dir = mkdtempSync(join(root, "run-"));
  saveResult(dir, "manifest", {
    model,
    version: execFileSync("codex", ["--version"], { encoding: "utf8" }).trim(),
    conditions,
    repeats,
    cases: selection.map(({ id }) => id),
    started: new Date(),
  });
  console.log(dir);
  return dir;
}

async function runCase(
  { id, question, expectations }: InvestigationCase,
  workspace: Workspace,
  repeats: number,
  dir: string,
) {
  const { records, skill, token } = workspace;
  const save = (name: string, result: unknown) => {
    if (JSON.stringify(result).includes(token)) {
      throw new Error("Unexpected credential in output.");
    }
    saveResult(dir, name, result);
  };

  save(id, { question, records, skill, expectations });
  for (let repeat = 1; repeat <= repeats; repeat++) {
    const { completed, failed } = await investigateEachWay(question, workspace);
    for (const trial of completed) {
      save(trialName(id, repeat, trial.condition), trial);
      console.log(id, repeat, trial.condition, trial.calls.length, "tool calls");
    }
    if (failed.length) {
      throw new Error(
        `${id} trial ${repeat} failed for ${failed.join(", ")}. Completed answers are preserved.`,
      );
    }
  }
}

async function investigateEachWay(question: string, workspace: Workspace) {
  const results = await Promise.allSettled(
    conditions.map((condition) => investigate(condition, question, workspace)),
  );
  return {
    completed: results.filter((result) => result.status === "fulfilled").map(({ value }) => value),
    failed: conditions.filter((_, index) => results[index]?.status === "rejected"),
  };
}

if (import.meta.main) {
  const { selection, repeats } = plan(process.argv.slice(2));
  if (repeats) await runLive(selection, repeats, join(import.meta.dirname, "output"));
  else await checkCases(selection);
}
