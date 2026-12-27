import { execFile, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, rmdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { sessionMinutes } from "../core/analysts.ts";
import type { SessionEnding } from "../core/errors.ts";

const execute = promisify(execFile);

type Analyst = { command: string; name: string; product: string };

/**
 * A session that ended without an answer. The message says how, and never quotes the session.
 * `missing` means the coding agent isn't installed. `outdated` means it is too old to keep away
 * from other files. `timedOut` means it reached the time a session gets. `stopped` means something
 * else ended it first: the Analysis was no longer wanted, or the process was killed from outside,
 * as the system does when memory runs out. Any other reason says how it ended by itself.
 */
export class SessionFailure extends Error {
  readonly reason: "missing" | "outdated" | "timedOut" | "stopped" | SessionEnding;
  constructor(message: string, reason: SessionFailure["reason"]) {
    super(message);
    this.reason = reason;
  }
}

/**
 * Whose sign-in a session uses, what it must not read, and what stops it early. Without `signIn`,
 * the session uses the agent home of this process. With it, a missing `home` means the agent's
 * default one. `hidden` adds to the files that no session may read. `onStart` hears once the coding
 * agent has started with the prompt.
 */
export type SessionControl = {
  readonly signIn?: { readonly home: string | undefined };
  readonly hidden?: readonly string[];
  readonly signal?: AbortSignal;
  readonly onStart?: (() => void) | undefined;
};

/** The agent home a session runs with, given the one this process has. */
export function sessionHome({ signIn }: SessionControl, own: string | undefined) {
  return signIn ? signIn.home : own;
}

// A launcher can pass a request to stop on to the program it started, but it can't pass on a kill.
const graceMs = 5000;

/**
 * Stops a session that takes too long or is no longer wanted. `failure` says which came first.
 * It stays empty when something else ends the process, so a kill from outside is told apart.
 */
function limitSession({ name }: Analyst, child: ChildProcess, signal: AbortSignal | undefined) {
  let failure: SessionFailure | undefined;
  let kill: NodeJS.Timeout | undefined;

  const stop = (reason: SessionFailure) => {
    if (failure) return;
    failure = reason;
    child.kill("SIGTERM");
    kill = setTimeout(() => child.kill("SIGKILL"), graceMs);
  };
  const timeOut = () => stop(new SessionFailure(`${name} analysis failed (timed out)`, "timedOut"));
  const interrupt = () =>
    stop(new SessionFailure(`${name} analysis failed (interrupted)`, "stopped"));

  const limit = setTimeout(timeOut, sessionMinutes * 60_000);
  signal?.addEventListener("abort", interrupt, { once: true });
  if (signal?.aborted) interrupt();

  return {
    get failure() {
      return failure;
    },
    [Symbol.dispose]() {
      clearTimeout(limit);
      clearTimeout(kill);
      signal?.removeEventListener("abort", interrupt);
    },
  };
}

// execFile embeds stderr in the message, which can include Record contents.
function processFailure({ name, product }: Analyst, error: unknown) {
  const code = error instanceof Error && "code" in error ? error.code : undefined;
  if (code === "ENOENT")
    return new SessionFailure(`Install ${product} to generate an analysis.`, "missing");
  if (code === "ERR_CHILD_PROCESS_STDIO_MAXBUFFER") {
    return new SessionFailure(`${name} analysis exceeded the output limit.`, "outputLimit");
  }

  // A process that a signal ended has no exit code, even if it had already refused the prompt.
  const ended = typeof code === "number" || typeof code === "string";
  if (ended) return new SessionFailure(`${name} analysis failed (exit ${code})`, { exit: code });
  const signal = error instanceof Error && "signal" in error ? String(error.signal) : "a signal";
  return new SessionFailure(`${name} analysis failed (ended by ${signal})`, "stopped");
}

// Claude Code keeps sockets in its temporary directory, and their paths can't exceed 104 characters.
const shortName = (bytes: number) => randomBytes(bytes).toString("base64url");

/**
 * A new directory for one session, which no other session can find. Analyses can run at the same
 * time as the same user, and an agent's sandbox can't hide the directory of one that starts later.
 * So the name can't be guessed, and the directory around it can't be listed, not even while it's
 * made or removed. A session can't change that, because it can only read.
 */
export function privateDirectory(prefix: string) {
  const around = join(tmpdir(), `${prefix}${shortName(6)}`);
  const path = join(around, shortName(12));
  mkdirSync(around, { mode: 0o300 });
  mkdirSync(path, { mode: 0o700 });
  return {
    path,
    [Symbol.dispose]: () => {
      rmSync(path, { recursive: true, force: true });
      if (existsSync(around)) rmdirSync(around);
    },
  };
}

/** The JSON files a session may read, by name. */
export type Files = Readonly<Record<string, unknown>>;

export function writeFiles(directory: string, files: Files) {
  for (const [name, contents] of Object.entries(files))
    writeFileSync(join(directory, name), JSON.stringify(contents, null, 2));
}

type Invocation = {
  args: string[];
  cwd: string;
  env: NodeJS.ProcessEnv;
  prompt: string;
  signal?: AbortSignal | undefined;
  onStart?: (() => void) | undefined;
};

export async function runAnalystProcess(
  analyst: Analyst,
  { args, cwd, env, prompt, signal, onStart }: Invocation,
) {
  // A read-only session can still write temporary files, which a parallel Analysis must not find.
  using scratch = privateDirectory("friction-analysis-tmp-");
  const command = execute(analyst.command, args, {
    cwd,
    env: { ...env, TMPDIR: scratch.path },
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
  });
  if (onStart) command.child.once("spawn", onStart);
  // The session ends once the process has, so its files outlive whatever still reads them.
  using limits = limitSession(analyst, command.child, signal);

  command.child.stdin?.on("error", () => command.child.kill()).end(prompt);

  // An analyst that was asked to stop can still end as if it had finished.
  const outcome = await command.then(
    ({ stdout }) => stdout,
    (error: unknown) => processFailure(analyst, error),
  );
  if (limits.failure) throw limits.failure;
  if (outcome instanceof SessionFailure) throw outcome;
  return outcome;
}
