import { mkdtempDisposableSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Schema } from "effect";
import {
  runAnalystProcess,
  SessionFailure,
  sessionHome,
  writeFiles,
  type Files,
  type SessionControl,
} from "./analyst-process.ts";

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

function invokeCodex(cwd: string, prompt: string, control: SessionControl) {
  const { HOME, PATH, CODEX_HOME } = process.env;
  const env = { HOME, PATH, CODEX_HOME: sessionHome(control, CODEX_HOME) };
  return runAnalystProcess(codex, { args, cwd, env, prompt, signal: control.signal });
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
    throw new SessionFailure("Codex analysis failed (invalid output)");
  }
}

export async function runCodex(
  prompt: string,
  files: Files,
  schema: object,
  control: SessionControl = {},
) {
  using workspace = mkdtempDisposableSync(join(tmpdir(), "friction-analysis-"));
  writeFiles(workspace.path, { ...files, [schemaFile]: schema });

  const stdout = await invokeCodex(workspace.path, prompt, control);
  return readOutput(stdout, workspace.path);
}
