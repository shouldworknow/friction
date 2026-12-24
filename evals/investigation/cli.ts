import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { cases, type InvestigationCase } from "./cases.ts";
import { conditions, investigate, model } from "./codex.ts";
import { openWorkspace } from "./workspace.ts";

export function plan(args: string[]) {
  const { values } = parseArgs({
    args,
    options: { live: { type: "string" }, case: { type: "string" } },
  });
  const selection = cases.filter((c) => values.case === undefined || c.id === values.case);
  if (!selection.length || (values.live !== undefined && !/^[123]$/.test(values.live))) {
    throw new Error("Usage: node evals/investigation/cli.ts [--case <id>] [--live 1|2|3]");
  }
  return { selection, repeats: Number(values.live ?? 0) };
}

async function runCase(example: InvestigationCase, repeats: number, dir: string) {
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
      conditions.map((condition) => investigate(condition, question, workspace)),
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

function output(repeats: number, root: string, selection: readonly InvestigationCase[]) {
  mkdirSync(root, { recursive: true });
  const dir = mkdtempSync(join(root, "run-"));
  const version = execFileSync("codex", ["--version"], { encoding: "utf8" }).trim();
  writeFileSync(
    join(dir, "manifest.json"),
    JSON.stringify(
      {
        model,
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
  const { selection, repeats } = plan(args);
  const dir = repeats ? output(repeats, root, selection) : "";
  for (const example of selection) await runCase(example, repeats, dir);
  return dir;
}

if (import.meta.main) await run(process.argv.slice(2), join(import.meta.dirname, "output"));
