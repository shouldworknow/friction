import { execFile } from "node:child_process";
import { mkdtempDisposableSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { Schema } from "effect";
import { codexPrompt } from "./analyst-prompt.ts";
import { Analysis, type AnalysisInput, validateAnalysis } from "./analysis.ts";

const execute = promisify(execFile);

async function invokeCodex(cwd: string, prompt: string) {
  const { HOME, PATH, TMPDIR, CODEX_HOME } = process.env;
  const command = execute(
    "codex",
    [
      "exec",
      "--ephemeral",
      "--ignore-user-config",
      "--skip-git-repo-check",
      "--sandbox",
      "read-only",
      "--output-schema",
      "analysis.schema.json",
      "--output-last-message",
      "analysis.json",
      "--json",
      "-",
    ],
    {
      cwd,
      env: { HOME, PATH, TMPDIR, CODEX_HOME },
      encoding: "utf8",
      timeout: 6 * 60_000,
      killSignal: "SIGKILL",
      maxBuffer: 16 * 1024 * 1024,
    },
  );
  command.child.stdin?.on("error", () => command.child.kill()).end(prompt);
  const { stdout } = await command.catch((error: unknown) => {
    // execFile embeds stderr in the message, which can include Record contents.
    const code = error instanceof Error && "code" in error ? error.code : undefined;
    if (code === "ENOENT") throw new Error("Install Codex CLI to run --codex.");
    if (code === "ERR_CHILD_PROCESS_STDIO_MAXBUFFER")
      throw new Error("Codex analysis exceeded the output limit.");
    const reason = command.child.killed ? "timed out or interrupted" : "exit " + String(code);
    throw new Error("Codex analysis failed (" + reason + ")");
  });
  return stdout;
}

const completed = Schema.is(Schema.Struct({ type: Schema.Literal("turn.completed") }));

function readOutput(stdout: string, resultFile: string) {
  try {
    const events = stdout
      .trim()
      .split("\n")
      .map((line): unknown => JSON.parse(line));
    if (!completed(events.at(-1))) throw new Error("Missing turn completion");
    const candidate: unknown = JSON.parse(readFileSync(resultFile, "utf8"));
    return { events, candidate };
  } catch {
    // Parsing errors can include model output or private diagnostic text.
    throw new Error("Codex analysis failed (invalid output)");
  }
}

export async function analyzeWithCodex(input: AnalysisInput) {
  using workspace = mkdtempDisposableSync(join(tmpdir(), "friction-analysis-"));
  const file = (name: string) => join(workspace.path, name);
  const { schema } = Schema.toJsonSchemaDocument(Analysis, { onExcessProperty: "error" });
  writeFileSync(file("records.json"), JSON.stringify(input.records, null, 2));
  writeFileSync(file("analysis.schema.json"), JSON.stringify(schema));
  const prompt = codexPrompt(input);
  const started = performance.now();
  const stdout = await invokeCodex(workspace.path, prompt);
  const { events, candidate } = readOutput(stdout, file("analysis.json"));
  return {
    analysis: validateAnalysis(candidate, input.records),
    trace: { prompt, elapsedMs: Math.round(performance.now() - started), events },
  };
}
