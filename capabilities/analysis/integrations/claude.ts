import { mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Schema } from "effect";
import { runAnalystProcess } from "./analyst-process.ts";
import { isolatedSession, sandboxedShell } from "../core/claude-code.ts";

const claude = { command: "claude", name: "Claude Code", product: "Claude Code" };
const model = "claude-sonnet-5-6";

// The repository holds reviewer expectations and saved reviews, which a model under test must not read.
const repository = join(import.meta.dirname, "../../..");

function invokeClaude(cwd: string, prompt: string, schema: object) {
  const { HOME, PATH, CLAUDE_CONFIG_DIR } = process.env;
  const args = [
    ...isolatedSession,
    "--model",
    model,
    "--effort",
    "medium",
    "--tools",
    "Bash,Read,Grep,Glob",
    ...sandboxedShell({ unreadable: repository, unwritable: cwd }),
    "--json-schema",
    JSON.stringify(schema),
  ];
  const env = { HOME, PATH, CLAUDE_CONFIG_DIR };
  return runAnalystProcess(claude, { args, cwd, env, prompt });
}

const answer = Schema.Struct({
  type: Schema.Literal("result"),
  subtype: Schema.Literal("success"),
  is_error: Schema.Literal(false),
  structured_output: Schema.Json,
});

function readOutput(stdout: string) {
  try {
    const events = stdout
      .trim()
      .split("\n")
      .map((line): unknown => JSON.parse(line));
    const { structured_output: candidate } = Schema.decodeUnknownSync(answer)(events.at(-1));
    return { events, candidate };
  } catch {
    // Parsing errors can include model output or private diagnostic text.
    throw new Error("Claude Code analysis failed (invalid output)");
  }
}

export async function runClaude(prompt: string, records: Schema.JsonObject, schema: object) {
  using workspace = mkdtempDisposableSync(join(tmpdir(), "friction-analysis-"));
  writeFileSync(join(workspace.path, "records.json"), JSON.stringify(records, null, 2));

  const stdout = await invokeClaude(workspace.path, prompt, schema);
  return readOutput(stdout);
}
