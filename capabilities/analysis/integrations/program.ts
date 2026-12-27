import { spawn, type ChildProcess, type ChildProcessWithoutNullStreams } from "node:child_process";
import type { Readable } from "node:stream";

// A program can pass a request to stop on to what it started, but it can't pass on a kill.
const graceSeconds = 5;

function signalGroup(leader: number, signal: NodeJS.Signals) {
  try {
    process.kill(-leader, signal);
  } catch {
    // Everything in the group has ended.
  }
}

/**
 * Stops the group if this process ends first, even if it's killed or crashes. The pipe to the guard
 * closes then, which is all that the guard waits for. It starts a few milliseconds after the
 * program, so a kill in between goes unnoticed. Returns a function that ends the guard.
 */
function guard(leader: number) {
  // Some shells only accept a group after a signal that is named with -s.
  const signal = (name: string) => `kill -s ${name} -- -${leader}`;
  const stop = `${signal("TERM")}; sleep ${graceSeconds}; ${signal("KILL")}`;
  const child = spawn("/bin/sh", ["-c", `read -r _; ${stop}`], {
    detached: true,
    env: { PATH: "/usr/bin:/bin" },
    stdio: ["pipe", "ignore", "ignore"],
  });
  // The program can do its work without a guard.
  child.on("error", () => {});
  return () => child.pid && signalGroup(child.pid, "SIGKILL");
}

const mostOutput = 16 * 1024 * 1024;

function collectOutput({ stdout, stderr }: Streams, onExceeded: () => void) {
  const chunks: Buffer[] = [];
  const collected = { exceeded: false, text: () => Buffer.concat(chunks).toString("utf8") };
  for (const stream of [stdout, stderr]) {
    let size = 0;
    stream.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (collected.exceeded) return;
      if (stream === stdout) chunks.push(chunk);
      if (size <= mostOutput) return;
      collected.exceeded = true;
      onExceeded();
    });
  }
  return collected;
}

type Streams = { readonly stdout: Readable; readonly stderr: Readable };

type Options = {
  readonly cwd: string;
  readonly env: NodeJS.ProcessEnv;
  readonly input: string;
  readonly onStart?: (() => void) | undefined;
};

export type Ended =
  /** Why it couldn't start. */
  | { readonly error: Error }
  | {
      readonly error?: undefined;
      readonly stdout: string;
      /** Whether it was stopped for saying too much. */
      readonly exceeded: boolean;
      readonly code: number | null;
      readonly signal: NodeJS.Signals | null;
    };

const hasEnded = ({ exitCode, signalCode }: ChildProcess) =>
  exitCode !== null || signalCode !== null;

function supervise(child: ChildProcessWithoutNullStreams, leader: number) {
  const dismissGuard = guard(leader);
  let grace: NodeJS.Timeout | undefined;

  // Something that left the group can still hold the output open, and nobody wants it any more.
  function endTheRest() {
    signalGroup(leader, "SIGKILL");
    child.stdout.destroy();
    child.stderr.destroy();
  }

  function stop() {
    if (grace) return;
    grace = setTimeout(() => signalGroup(leader, "SIGKILL"), graceSeconds * 1000);
    if (hasEnded(child)) endTheRest();
    else signalGroup(leader, "SIGTERM");
  }

  const output = collectOutput(child, stop);
  // Unless it was stopped, something it started can still be passing on what it said.
  child.once("exit", () => grace && endTheRest());
  const ended = new Promise<Ended>((resolve) => {
    child.once("close", (code, signal) => {
      clearTimeout(grace);
      signalGroup(leader, "SIGKILL");
      dismissGuard();
      resolve({ stdout: output.text(), exceeded: output.exceeded, code, signal });
    });
  });
  return { stop, ended };
}

/**
 * Runs a program that doesn't outlive this process. `stop` asks the program and its process group
 * to stop, and kills what is left after a moment. `ended` waits until the program has stopped.
 *
 * The group holds what the program starts, such as the real Codex behind its launcher. The shell
 * commands of Codex and Claude Code leave it, and each agent ends them itself.
 */
export function runProgram(command: string, args: readonly string[], options: Options) {
  const { cwd, env, input, onStart } = options;
  const child = spawn(command, args, { cwd, env, detached: true, stdio: "pipe" });
  const failed = new Promise<Ended>((resolve) => {
    child.once("error", (error) => resolve({ error }));
  });
  // Without a process, it may have no streams either.
  if (!child.pid) return { stop: () => {}, ended: failed };

  if (onStart) child.once("spawn", onStart);
  const program = supervise(child, child.pid);
  child.stdin.on("error", () => child.kill()).end(input);
  return program;
}
