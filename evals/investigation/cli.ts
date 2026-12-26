import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { analyzeSources, planAnalysis } from "./analyst.ts";
import { resolveChecklist, type InvestigationCase } from "./cases/case.ts";
import { cases } from "./cases/cases.ts";
import { claude } from "./investigators/claude.ts";
import { codex } from "./investigators/codex.ts";
import { conditions } from "./conditions.ts";
import { investigate, type Investigator } from "./investigators/investigator.ts";
import { saveResult, trialName, type SavedTrial } from "./results.ts";
import { openWorkspace, type Workspace } from "./workspace.ts";

type Plan = {
  selection: readonly InvestigationCase[];
  repeats: number;
  investigator: Investigator;
  limitMs: number;
};

export function plan(args: string[]): Plan {
  const { values } = parseArgs({
    args,
    options: {
      live: { type: "string" },
      case: { type: "string" },
      investigator: { type: "string", default: "codex" },
      limit: { type: "string", default: "120" },
    },
  });
  const selection = cases.filter(({ id }) => values.case === undefined || id === values.case);
  const investigator = [codex, claude].find(({ command }) => command === values.investigator);
  const hasValidRepeats = values.live === undefined || /^[123]$/.test(values.live);
  const hasValidLimit = /^[1-9]\d*$/.test(values.limit);
  if (!selection.length || !investigator || !hasValidRepeats || !hasValidLimit) {
    throw new Error(
      "Usage: node evals/investigation/cli.ts [--case <id>] [--live 1|2|3] [--investigator codex|claude] [--limit <seconds>]",
    );
  }
  return {
    selection,
    repeats: Number(values.live ?? 0),
    investigator,
    limitMs: Number(values.limit) * 1000,
  };
}

function printEvidence({ id, transcripts }: InvestigationCase, { records }: Workspace) {
  console.log(id, transcripts.length, "Sources,", records.length, "Records");
}

async function checkCases(selection: readonly InvestigationCase[]) {
  for (const example of selection) {
    await using workspace = await openWorkspace(example.transcripts);
    await planAnalysis(workspace);
    printEvidence(example, workspace);
  }
}

export async function runLive(live: Plan, root: string) {
  const dir = startRun(live, root);
  for (const example of live.selection) {
    await using workspace = await openWorkspace(example.transcripts);
    printEvidence(example, workspace);
    await runCase(example, workspace, live, dir);
  }
  return dir;
}

function startRun({ selection, repeats, investigator, limitMs }: Plan, root: string) {
  const { command, model } = investigator;
  mkdirSync(root, { recursive: true });
  const dir = mkdtempSync(join(root, "run-"));
  saveResult(dir, "manifest", {
    investigator: command,
    model,
    version: execFileSync(command, ["--version"], { encoding: "utf8" }).trim(),
    conditions,
    repeats,
    limitSeconds: limitMs / 1000,
    cases: selection.map(({ id }) => id),
    started: new Date(),
  });
  console.log(dir);
  return dir;
}

async function runCase(
  { id, question, expectations, checklist }: InvestigationCase,
  workspace: Workspace,
  live: Plan,
  dir: string,
) {
  const { records, sourceIds, skill, token, analyses } = workspace;
  const save = (name: string, result: unknown) => {
    const saved = JSON.stringify(result);
    if (saved.includes(token) || saved.includes(analyses.authorization)) {
      throw new Error("Unexpected credential in output.");
    }
    saveResult(dir, name, result);
  };

  save(id, {
    question,
    records,
    skill,
    expectations,
    checklist: checklist && resolveChecklist(checklist, sourceIds),
  });
  for (let repeat = 1; repeat <= live.repeats; repeat++) {
    const { completed, failed } = await investigateEachWay(live, question, workspace);
    for (const trial of completed) {
      save(trialName(id, repeat, trial.condition), trial);
      console.log(id, repeat, trial.condition, describeOutcome(trial));
    }
    if (failed.length) {
      throw new Error(
        `${id} trial ${repeat} failed for ${failed.join(", ")}. Completed answers are preserved.`,
      );
    }
  }
}

function describeOutcome(trial: SavedTrial) {
  if ("timedOut" in trial) return "timed out";
  return "calls" in trial
    ? `${trial.calls.length} tool calls`
    : `${trial.findings.length} Findings`;
}

async function investigateEachWay(
  { investigator, limitMs }: Plan,
  question: string,
  workspace: Workspace,
) {
  const results = await Promise.allSettled(
    conditions.map((condition) =>
      condition === "analyze"
        ? analyzeSources(investigator, question, workspace, AbortSignal.timeout(limitMs))
        : investigate(investigator, condition, question, workspace, limitMs),
    ),
  );
  return {
    completed: results.filter((result) => result.status === "fulfilled").map(({ value }) => value),
    failed: conditions.filter((_, index) => results[index]?.status === "rejected"),
  };
}

if (import.meta.main) {
  const requested = plan(process.argv.slice(2));
  if (requested.repeats) await runLive(requested, join(import.meta.dirname, "output"));
  else await checkCases(requested.selection);
}
