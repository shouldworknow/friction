import { execFile } from "node:child_process";
import { mkdtempDisposableSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { Schema } from "effect";
import { codexPrompt } from "./analyst-prompt.ts";
import { analysisJsonSchema, type AnalysisInput, validateAnalysis } from "./analysis.ts";

const execute = promisify(execFile);

const schemaFile = "analysis.schema.json";
const resultFile = "analysis.json";

const args = [
  "exec",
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

// execFile embeds stderr in the message, which can include Record contents.
function processFailure(error: unknown, killed: boolean) {
  const code = error instanceof Error && "code" in error ? error.code : undefined;
  if (code === "ENOENT") return new Error("Install Codex CLI to run --codex.");
  if (code === "ERR_CHILD_PROCESS_STDIO_MAXBUFFER") {
    return new Error("Codex analysis exceeded the output limit.");
  }

  const reason = killed ? "timed out or interrupted" : "exit " + String(code);
  return new Error(`Codex analysis failed (${reason})`);
}

async function invokeCodex(cwd: string, prompt: string) {
  const { HOME, PATH, TMPDIR, CODEX_HOME } = process.env;
  const command = execute("codex", args, {
    cwd,
    env: { HOME, PATH, TMPDIR, CODEX_HOME },
    encoding: "utf8",
    timeout: 6 * 60_000,
    killSignal: "SIGKILL",
    maxBuffer: 16 * 1024 * 1024,
  });

  command.child.stdin?.on("error", () => command.child.kill()).end(prompt);

  try {
    const { stdout } = await command;
    return stdout;
  } catch (error) {
    throw processFailure(error, command.child.killed);
  }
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

function prepareWorkspace(cwd: string, records: AnalysisInput["records"]) {
  writeFileSync(join(cwd, "records.json"), JSON.stringify(records, null, 2));
  writeFileSync(join(cwd, schemaFile), JSON.stringify(analysisJsonSchema()));
}

export async function analyzeWithCodex(input: AnalysisInput) {
  using workspace = mkdtempDisposableSync(join(tmpdir(), "friction-analysis-"));
  prepareWorkspace(workspace.path, input.records);

  const prompt = codexPrompt(input);
  const started = performance.now();
  const stdout = await invokeCodex(workspace.path, prompt);

  const { events, candidate } = readOutput(stdout, workspace.path);
  const analysis = validateAnalysis(candidate, input.records);
  const elapsedMs = Math.round(performance.now() - started);

  return { analysis, trace: { prompt, elapsedMs, events } };
}
