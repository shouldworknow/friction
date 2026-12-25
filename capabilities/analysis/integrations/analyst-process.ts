import { execFile } from "node:child_process";
import { mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const execute = promisify(execFile);

type Analyst = { command: string; name: string; product: string };

// execFile embeds stderr in the message, which can include Record contents.
function processFailure({ name, product }: Analyst, error: unknown) {
  const code = error instanceof Error && "code" in error ? error.code : undefined;
  if (code === "ENOENT") return new Error(`Install ${product} to generate an analysis.`);
  if (code === "ERR_CHILD_PROCESS_STDIO_MAXBUFFER") {
    return new Error(`${name} analysis exceeded the output limit.`);
  }

  // A process that was stopped has no exit code, even if it had already refused the prompt.
  const ended = typeof code === "number" || typeof code === "string";
  const reason = ended ? `exit ${code}` : "timed out or interrupted";
  return new Error(`${name} analysis failed (${reason})`);
}

/** The JSON files a session may read, by name. */
export type Files = Readonly<Record<string, unknown>>;

export function writeFiles(directory: string, files: Files) {
  for (const [name, contents] of Object.entries(files))
    writeFileSync(join(directory, name), JSON.stringify(contents, null, 2));
}

type Invocation = { args: string[]; cwd: string; env: NodeJS.ProcessEnv; prompt: string };

export async function runAnalystProcess(analyst: Analyst, { args, cwd, env, prompt }: Invocation) {
  // A read-only session can still write temporary files, which a parallel Analysis must not find.
  using scratch = mkdtempDisposableSync(join(tmpdir(), "friction-analysis-tmp-"));
  const command = execute(analyst.command, args, {
    cwd,
    env: { ...env, TMPDIR: scratch.path },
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
    throw processFailure(analyst, error);
  }
}
