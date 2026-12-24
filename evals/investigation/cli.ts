import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { cases, type InvestigationCase } from "./cases.ts";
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
    },
  });
  const selection = cases.filter((c) => values.case === undefined || c.id === values.case);
  const investigator = investigators[values.investigator];
  if (
    !selection.length ||
    !investigator ||
    (values.live !== undefined && !/^[123]$/.test(values.live))
  ) {
    throw new Error(
      "Usage: node evals/investigation/cli.ts [--case <id>] [--live 1|2|3] [--investigator codex|claude]",
    );
  }
  return { selection, repeats: Number(values.live ?? 0), investigator };
}

type Plan = ReturnType<typeof plan>;

async function runCase(example: InvestigationCase, { repeats, investigator }: Plan, dir: string) {
  const { id, question, transcripts, expectations } = example;
  await using workspace = await openWorkspace(transcripts);
  const { records, skill } = workspace;
  console.log(id, transcripts.length, "Sources,", records.length, "Records");
  if (!repeats) return;
  const save = (suffix: string, data: unknown) => {
    const json = JSON.stringify(data, null, 2);
    if (json.includes(workspace.authorization.slice(7)))
      throw new Error("Unexpected credential in output.");
    writeFileSync(join(dir, id + suffix + ".json"), json + "\n", { flag: "wx", mode: 0o600 });
  };
  save("", { question, records, skill, expectations });
  for (let trial = 1; trial <= repeats; trial++) {
    const results = await Promise.allSettled(
      conditions.map((condition) => investigate(investigator, condition, question, workspace)),
    );
    const failed = [];
    for (const [index, result] of results.entries()) {
      if (result.status === "fulfilled") {
        save("-" + trial + "-" + conditions[index], result.value);
        console.log(id, trial, result.value.condition, result.value.calls.length, "tool calls");
      } else {
        failed.push(conditions[index]);
      }
    }
    if (failed.length)
      throw new Error(
        id +
          " trial " +
          trial +
          " failed for " +
          failed.join(", ") +
          ". Completed answers are preserved.",
      );
  }
}

function output({ repeats, selection, investigator }: Plan, root: string) {
  mkdirSync(root, { recursive: true });
  const dir = mkdtempSync(join(root, "run-"));
  const version = execFileSync(investigator.command, ["--version"], { encoding: "utf8" }).trim();
  writeFileSync(
    join(dir, "manifest.json"),
    JSON.stringify(
      {
        investigator: investigator.command,
        model: investigator.model,
        version,
        conditions,
        repeats,
        cases: selection.map((c) => c.id),
        started: new Date(),
      },
      null,
      2,
    ) + "\n",
  );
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
