import { mkdirSync, mkdtempSync } from "node:fs";
import { basename, join, relative, resolve } from "node:path";
import { collect } from "./run.ts";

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

function parse([mode, ...options]: string[]) {
  const [five, ...others] = options;
  if (mode !== "--live" || others.length > 0 || (five !== undefined && five !== "--five"))
    throw new Error("Usage: vp run investigate --live [--five]");
  return five ? 5 : 1;
}

const quoted = (path: string) => JSON.stringify(relative(process.cwd(), path));

/** The commands that bring the sessions into a Workspace of their own. */
function importing(dir: string, transcripts: readonly string[]) {
  const workspace = basename(dir);
  return [
    `vp run friction workspace create ${workspace}`,
    ...transcripts.map(
      (path) => `vp run friction import codex ${quoted(path)} --workspace ${workspace}`,
    ),
  ];
}

/** Runs the Scenario against Harbor, and says how to import the sessions. */
export async function investigate(args: string[], output: string) {
  const count = parse(args);

  mkdirSync(output, { recursive: true });
  const dir = mkdtempSync(join(output, "harbor-"));
  // Each finished Run is there to import, even if a later one fails.
  console.log("Saving Runs to", dir);

  const { transcripts } = await collectRuns(dir, count);
  return importing(dir, transcripts);
}

if (import.meta.main) {
  try {
    const commands = await investigate(process.argv.slice(2), resolve("examples/harbor/output"));
    console.log(["Import the sessions into Friction:", ...commands].join("\n"));
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Investigation failed");
    process.exitCode = 1;
  }
}
