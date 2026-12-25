import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { resolveChecklist, type InvestigationCase } from "./case.ts";
import { cases } from "./cases.ts";
import { claude } from "./claude.ts";
import { codex } from "./codex.ts";
import { conditions, investigate, type Investigator } from "./investigator.ts";
import { openWorkspace } from "./workspace.ts";

const investigators: Record<string, Investigator> = { codex, claude };

export function plan(args: string[]) {
  const { values } = parseArgs({
    args,
    options: {
      live: { type: "string" },
      case: { type: "string" },
      investigator: { type: "string", default: "codex" },
      limit: { type: "string", default: "120" },
    },
  });
  const selection = cases.filter((c) => values.case === undefined || c.id === values.case);
  const investigator = investigators[values.investigator];
  if (
    !selection.length ||
    !investigator ||
    (values.live !== undefined && !/^[123]$/.test(values.live)) ||
    !/^[1-9]\d*$/.test(values.limit)
  ) {
    throw new Error(
      "Usage: node evals/investigation/cli.ts [--case <id>] [--live 1|2|3] [--investigator codex|claude] [--limit <seconds>]",
    );
  }
  const limitMs = Number(values.limit) * 1000;
  return { selection, repeats: Number(values.live ?? 0), investigator, limitMs };
}

type Plan = ReturnType<typeof plan>;

async function runCase(example: InvestigationCase, planned: Plan, dir: string) {
  const { repeats, investigator, limitMs } = planned;
  const { id, question, transcripts, expectations, checklist } = example;
  await using workspace = await openWorkspace(transcripts);
  const { records, skill } = workspace;
  console.log(id, transcripts.length, "Sources,", records.length, "Records");
  if (!repeats) return;
  const save = (suffix: string, data: unknown) => {
    const json = JSON.stringify(data, null, 2);
    if (json.includes(workspace.authorization.slice(7)))
      throw new Error("Unexpected credential in output.");
    writeFileSync(join(dir, `${id}${suffix}.json`), `${json}\n`, { flag: "wx", mode: 0o600 });
  };
  const resolved = checklist && resolveChecklist(checklist, workspace.sourceIds);
  save("", { question, records, skill, expectations, ...(resolved && { checklist: resolved }) });
  for (let trial = 1; trial <= repeats; trial++) {
    const results = await Promise.allSettled(
      conditions.map((condition) =>
        investigate(investigator, condition, question, workspace, limitMs),
      ),
    );
    const failed = [];
    for (const [index, result] of results.entries()) {
      if (result.status === "fulfilled") {
        const { value } = result;
        save(`-${trial}-${value.condition}`, value);
        const outcome = "timedOut" in value ? "timed out" : `${value.calls.length} tool calls`;
        console.log(id, trial, value.condition, outcome);
      } else {
        failed.push(conditions[index]);
      }
    }
    if (failed.length)
      throw new Error(
        `${id} trial ${trial} failed for ${failed.join(", ")}. Completed answers are preserved.`,
      );
  }
}

function output({ repeats, selection, investigator, limitMs }: Plan, root: string) {
  mkdirSync(root, { recursive: true });
  const dir = mkdtempSync(join(root, "run-"));
  const version = execFileSync(investigator.command, ["--version"], { encoding: "utf8" }).trim();
  const manifest = {
    investigator: investigator.command,
    model: investigator.model,
    version,
    conditions,
    repeats,
    limitSeconds: limitMs / 1000,
    cases: selection.map((c) => c.id),
    started: new Date(),
  };
  writeFileSync(join(dir, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(dir);
  return dir;
}

export async function run(args: string[], root: string) {
  const planned = plan(args);
  const dir = planned.repeats ? output(planned, root) : "";
  for (const example of planned.selection) await runCase(example, planned, dir);
  return dir;
}

if (import.meta.main) await run(process.argv.slice(2), join(import.meta.dirname, "output"));
