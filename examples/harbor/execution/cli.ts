import { mkdirSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { basename, join, relative, resolve } from "node:path";
import { parseArgs } from "node:util";
import { Schema } from "effect";
import { collect } from "./run.ts";
import { SavedInvestigation, savedRecords } from "./saved-runs.ts";
import { runTranscript } from "./transcripts.ts";

const usage = `Usage: vp run investigate --live [--five] [--workspace <name>]
       vp run investigate --saved <${SavedInvestigation.literals.join("|")}> [--workspace <name>]`;

async function collectRuns(dir: string, count: 1 | 5) {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  process.once("SIGINT", cancel);
  process.once("SIGTERM", cancel);
  try {
    return await collect(dir, count, controller.signal);
  } finally {
    process.off("SIGINT", cancel);
    process.off("SIGTERM", cancel);
  }
}

function parse(args: string[]) {
  try {
    const { values } = parseArgs({
      args,
      options: {
        live: { type: "boolean", default: false },
        five: { type: "boolean", default: false },
        saved: { type: "string" },
        workspace: { type: "string" },
      },
    });
    const { live, five, saved, workspace } = values;
    if (live && saved === undefined) return { count: five ? 5 : 1, workspace } as const;
    if (!live && !five && Schema.is(SavedInvestigation)(saved)) return { saved, workspace };
  } catch {
    // Node's own message doesn't say what the options are.
  }
  throw new Error(usage);
}

function writeSaved(dir: string, name: SavedInvestigation) {
  const records = savedRecords(name);
  for (const number of [1, 2, 3, 4, 5])
    writeFileSync(join(dir, `run-${number}.jsonl`), runTranscript(records, number));
}

const quoted = (value: string) => `'${value.replaceAll("'", String.raw`'\''`)}'`;

/** The commands that bring the sessions into Friction, by default into a Workspace of their own. */
function nextSteps(dir: string, existing: string | undefined) {
  const transcripts = readdirSync(dir).filter((file) => file.endsWith(".jsonl"));
  if (transcripts.length === 0) return [];

  const workspace = quoted(existing ?? basename(dir));
  const imports = transcripts.toSorted().map((file) => {
    const path = quoted(relative(process.cwd(), join(dir, file)));
    return `vp run friction import codex ${path} --workspace ${workspace}`;
  });
  // An import takes the next line it gets for the answer, so pasting them all would cancel each.
  const guide = "Run these one at a time. Each import waits for you to type save.";
  return existing === undefined
    ? [
        guide,
        `vp run friction workspace create ${workspace}`,
        ...imports,
        `vp run friction analyze --codex --workspace ${workspace}`,
      ]
    : [guide, ...imports];
}

/**
 * Runs the Scenario against Harbor, or takes Runs that were saved before, and says how to import the
 * sessions.
 */
export async function investigate(args: string[], output: string) {
  const options = parse(args);

  mkdirSync(output, { recursive: true });
  const dir = mkdtempSync(join(output, "harbor-"));
  console.log("Saving sessions to", dir);
  try {
    if (options.saved) writeSaved(dir, options.saved);
    else await collectRuns(dir, options.count);
  } finally {
    // Each finished Run is there to import, even if a later one fails.
    for (const step of nextSteps(dir, options.workspace)) console.log(step);
  }
}

if (import.meta.main) {
  try {
    await investigate(process.argv.slice(2), resolve("examples/harbor/output"));
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Investigation failed");
    process.exitCode = 1;
  }
}
