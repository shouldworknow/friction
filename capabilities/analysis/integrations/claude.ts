import { mkdtempDisposableSync } from "node:fs";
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
import { isolatedSession, sandboxedShell } from "../core/claude-code.ts";

const claude = { command: "claude", name: "Claude Code", product: "Claude Code" };
const model = "claude-sonnet-5-6";

// The repository holds reviewer expectations and saved reviews, which a model under test must not read.
const repository = join(import.meta.dirname, "../../..");

function invokeClaude(cwd: string, prompt: string, schema: object, control: SessionControl) {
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
  const env = { HOME, PATH, CLAUDE_CONFIG_DIR: sessionHome(control, CLAUDE_CONFIG_DIR) };
  return runAnalystProcess(claude, { args, cwd, env, prompt, signal: control.signal });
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
    throw new SessionFailure("Claude Code analysis failed (invalid output)");
  }
}

export async function runClaude(
  prompt: string,
  files: Files,
  schema: object,
  control: SessionControl = {},
) {
  using workspace = mkdtempDisposableSync(join(tmpdir(), "friction-analysis-"));
  writeFiles(workspace.path, files);

  const stdout = await invokeClaude(workspace.path, prompt, schema, control);
  return readOutput(stdout);
}
