import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Schema } from "effect";
import { SessionFailure, type Files, type SessionControl } from "../core/analyst-session.ts";
import { analystProducts, oldestCodex } from "../core/analysts.ts";
import { privateDirectory, runAnalystProcess, sessionHome, writeFiles } from "./analyst-process.ts";
import { unreadable } from "./unreadable.ts";

const schemaFile = "analysis.schema.json";
const resultFile = "analysis.json";

// Codex's everyday model, the counterpart of the one Claude Code analyzes with.
export const codexModel = "gpt-6.2-sol";

const args = [
  "exec",
  "--model",
  codexModel,
  "--ephemeral",
  "--ignore-user-config",
  "--skip-git-repo-check",
  // Codex would run the shell's startup files outside the sandbox and hand on what they export.
  "--disable",
  "shell_snapshot",
  "--output-schema",
  schemaFile,
  "--output-last-message",
  resultFile,
  "--json",
  "-",
];

const codex = { command: "codex", name: "Codex", product: analystProducts.codex };

const profile = "friction_analyst";

/**
 * A read-only session that also can't read the hidden paths. `--sandbox` must stay out: Codex
 * lets that flag replace the profile without saying so.
 */
function confined(hidden: readonly string[]) {
  const denied = hidden.map((path) => `${JSON.stringify(path)}="deny"`).join(",");
  return [
    "-c",
    `default_permissions="${profile}"`,
    "-c",
    `permissions.${profile}={extends=":read-only",filesystem={${denied}}}`,
  ];
}

const oldest = oldestCodex.split(".").map(Number);

// Only Codex's own line counts. A prerelease comes before the release it names.
function recentEnough(reported: string) {
  const found = /^codex-cli (\d+)\.(\d+)\.(\d+)(-\S+)?$/m.exec(reported);
  if (!found) return false;
  const [, major, minor, patch, prerelease] = found;
  const ahead = [major, minor, patch]
    .map((part, index) => Number(part) - (oldest[index] ?? 0))
    .find((difference) => difference !== 0);
  return ahead === undefined ? prerelease === undefined : ahead > 0;
}

async function invokeCodex(cwd: string, prompt: string, control: SessionControl) {
  const { HOME, PATH, CODEX_HOME } = process.env;
  const env = { HOME, PATH, CODEX_HOME: sessionHome(control, CODEX_HOME) };
  const { signal, onStart } = control;
  const version = await runAnalystProcess(codex, {
    args: ["--version"],
    cwd,
    env,
    prompt: "",
    signal,
  });
  if (!recentEnough(version))
    throw new SessionFailure(`Codex analysis needs Codex CLI ${oldestCodex} or newer`, "outdated");

  const session = [...args.slice(0, -1), ...confined(unreadable(control, "codex")), "-"];
  return runAnalystProcess(codex, { args: session, cwd, env, prompt, signal, onStart });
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
    throw new SessionFailure("Codex analysis failed (invalid output)", "invalidOutput");
  }
}

export async function runCodex(
  prompt: string,
  files: Files,
  schema: object,
  control: SessionControl = {},
) {
  using workspace = privateDirectory("friction-analysis-");
  writeFiles(workspace.path, { ...files, [schemaFile]: schema });

  const stdout = await invokeCodex(workspace.path, prompt, control);
  return readOutput(stdout, workspace.path);
}
