import { mkdtempDisposableSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Schema } from "effect";
import { runAnalystProcess } from "./analyst-process.ts";

const schemaFile = "analysis.schema.json";
const resultFile = "analysis.json";

// Codex's everyday model, the counterpart of the one Claude Code analyzes with.
const model = "gpt-6.2-sol";

const args = [
  "exec",
  "--model",
  model,
  "--ephemeral",
  "--ignore-user-config",
  "--skip-git-repo-check",
  "--sandbox",
  "read-only",
  "--output-schema",
  schemaFile,
  "--output-last-message",
  resultFile,
  "--json",
  "-",
];

const codex = { command: "codex", name: "Codex", product: "Codex CLI" };

function invokeCodex(cwd: string, prompt: string) {
  const { HOME, PATH, TMPDIR, CODEX_HOME } = process.env;
  return runAnalystProcess(codex, { args, cwd, env: { HOME, PATH, TMPDIR, CODEX_HOME }, prompt });
}

const completed = Schema.is(Schema.Struct({ type: Schema.Literal("turn.completed") }));

function readOutput(stdout: string, cwd: string) {
  try {
    const events = stdout
      .trim()
      .split("\n")
      .map((line): unknown => JSON.parse(line));
    if (!completed(events.at(-1))) throw new Error("Missing turn completion");

    const candidate: unknown = JSON.parse(readFileSync(join(cwd, resultFile), "utf8"));
    return { events, candidate };
  } catch {
    // Parsing errors can include model output or private diagnostic text.
    throw new Error("Codex analysis failed (invalid output)");
  }
}

export async function runCodex(prompt: string, records: Schema.JsonObject, schema: object) {
  using workspace = mkdtempDisposableSync(join(tmpdir(), "friction-analysis-"));
  writeFileSync(join(workspace.path, "records.json"), JSON.stringify(records, null, 2));
  writeFileSync(join(workspace.path, schemaFile), JSON.stringify(schema));

  const stdout = await invokeCodex(workspace.path, prompt);
  return readOutput(stdout, workspace.path);
}
