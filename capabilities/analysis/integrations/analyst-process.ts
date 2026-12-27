import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, rmdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sessionMinutes } from "../core/analysts.ts";
import type { SessionEnding } from "../core/errors.ts";
import { runProgram, type Ended } from "./program.ts";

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

/**
 * Stops a session that takes too long or is no longer wanted. `failure` says which came first.
 * It stays empty when something else ends the program, so a kill from outside is told apart.
 */
function limitSession({ name }: Analyst, stopProgram: () => void, signal: AbortSignal | undefined) {
  let failure: SessionFailure | undefined;

  const stop = (reason: SessionFailure) => {
    if (failure) return;
    failure = reason;
    stopProgram();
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
      signal?.removeEventListener("abort", interrupt);
    },
  };
}

// The message never quotes stderr, which can include Record contents.
function answerOf({ name, product }: Analyst, ended: Ended) {
  const failedWith = (exit: string | number) =>
    new SessionFailure(`${name} analysis failed (exit ${exit})`, { exit });
  if (ended.error) {
    const code = "code" in ended.error ? String(ended.error.code) : "unknown";
    return code === "ENOENT"
      ? new SessionFailure(`Install ${product} to generate an analysis.`, "missing")
      : failedWith(code);
  }
  if (ended.exceeded)
    return new SessionFailure(`${name} analysis exceeded the output limit.`, "outputLimit");
  if (ended.code === null) {
    const signal = ended.signal ?? "a signal";
    return new SessionFailure(`${name} analysis failed (ended by ${signal})`, "stopped");
  }
  return ended.code === 0 ? ended.stdout : failedWith(ended.code);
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
  const { stop, ended } = runProgram(analyst.command, args, {
    cwd,
    env: { ...env, TMPDIR: scratch.path },
    input: prompt,
    onStart,
  });
  using limits = limitSession(analyst, stop, signal);

  // The session ends once the program has, so its files outlive whatever still reads them.
  const answer = answerOf(analyst, await ended);
  // An analyst that was asked to stop can still end as if it had finished.
  if (limits.failure) throw limits.failure;
  if (answer instanceof SessionFailure) throw answer;
  return answer;
}
