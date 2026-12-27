import { spawn, spawnSync } from "node:child_process";
import { getEventListeners } from "node:events";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempDisposableSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { Effect, Fiber } from "effect";
import { afterEach, expect, onTestFinished, test, vi } from "vite-plus/test";
import { sessionMinutes } from "../core/analysts.ts";
import { sessionFindingsRequest } from "../core/session-findings.ts";
import { analyze, analysts, analyzeSessions, findingsRequest } from "../index.ts";
import { completed, installCodex } from "../testing.ts";
import { analystPrompt, verificationPrompt } from "../operations/analyst-prompt.ts";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

const input = {
  brief: "Study note taking.",
  goal: "Can people verify a save?",
  recordGuide: "reply is the full response.",
  ...findingsRequest({ request: "Save a note", reply: "Note saved" }),
};

const sessions = { ...input, ...sessionFindingsRequest(input.records) };

test("the analyst compares Runs unless the Records came another way", () => {
  expect(analystPrompt(input)).toContain("For each Run, compare what the actor told");
  expect(analystPrompt(sessions)).toContain("For each session, compare what the actor told");
  expect(analystPrompt(sessions)).toContain("for the sessions it applies to");
  expect(verificationPrompt(sessions)).toContain("about every session or no session");
  expect(`${analystPrompt(sessions)}${verificationPrompt(sessions)}`).not.toMatch(/\bRuns?\b/);
});

test("only sessions are asked to keep what happened apart from why it matters", () => {
  expect(analystPrompt(sessions)).toContain("Keep what the Records show apart");
  expect(analystPrompt(sessions)).not.toContain("Explain significance within the Claims");
  expect(verificationPrompt(sessions)).toContain("check the other parts of each Finding");
  // Without these, the check would drop advice to keep something and hide exceptions in Claims.
  expect(verificationPrompt(sessions)).toContain("neither a change nor something to keep");
  expect(verificationPrompt(sessions)).toContain("even if the draft missed it");
  // The ban on new Claims would forbid that exception.
  expect(verificationPrompt(sessions)).not.toContain("Do not add Findings or Claims.");
  expect(verificationPrompt(input)).toContain("Do not add Findings or Claims.");
  expect(analystPrompt(input)).toContain("Explain significance within the Claims");
  expect(verificationPrompt(input)).not.toContain("the other parts of each Finding");
});

test("a session signs in from the home it is given", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "analyst-test-"));
  const codex = installCodex(dir.path);
  vi.stubEnv("CODEX_HOME", "/home/of/the/server");

  await analyze(input, analysts.codex, { signIn: { home: "/home/of/the/terminal" } });

  expect(codex.invocation()).toHaveProperty("home", "/home/of/the/terminal");
  expect(codex.verification()).toHaveProperty("home", "/home/of/the/terminal");
});

// Naming the default home isn't the same as leaving it out: Claude Code then keeps its sign-in elsewhere.
test("a session told to use the default home doesn't get the one of this process", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "analyst-test-"));
  const codex = installCodex(dir.path);
  vi.stubEnv("CODEX_HOME", "/home/of/the/server");

  await analyze(input, analysts.codex, { signIn: { home: undefined } });

  expect(codex.invocation()).not.toHaveProperty("home");
});

test("without a home, a session signs in as the process that runs it", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "analyst-test-"));
  const codex = installCodex(dir.path);
  vi.stubEnv("CODEX_HOME", "/home/of/the/server");

  await analyze(input);

  expect(codex.invocation()).toHaveProperty("home", "/home/of/the/server");
});

test("an Analysis that is no longer wanted stops its analyst", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "analyst-test-"));
  const started = join(dir.path, "started");
  const stopped = join(dir.path, "stopped");
  writeFileSync(
    join(dir.path, "codex"),
    `#!/bin/sh\ntrap ': > "${stopped}"; exit 0' TERM\n: > "${started}"\nwhile :; do sleep 0.05; done\n`,
    { mode: 0o700 },
  );
  vi.stubEnv("PATH", `${dir.path}:/usr/bin:/bin`);
  const stop = new AbortController();

  const analysis = analyze(input, analysts.codex, { signal: stop.signal });
  await vi.waitFor(() => expect(existsSync(started)).toBe(true), 5000);
  stop.abort();

  // The Analysis ends only once the analyst has, after a chance to stop what it started.
  await expect(analysis).rejects.toMatchObject({
    message: "Codex analysis failed (interrupted)",
    reason: "stopped",
  });
  expect(existsSync(stopped)).toBe(true);
});

// Friction asks a Codex for its version before each session. Answering lets the session start.
const answeringVersion = '[ "$1" = --version ] && echo codex-cli 0.180.0 && exit\n';

/** A Codex that says when it has started, then works until something ends it. */
function installEndlessCodex(dir: string, started: string) {
  writeFileSync(
    join(dir, "codex"),
    `#!/bin/sh\n${answeringVersion}: > "${started}"\necho $$ > "${started}.pid"\nwhile :; do sleep 0.05; done\n`,
    { mode: 0o700 },
  );
  vi.stubEnv("PATH", `${dir}:/usr/bin:/bin`);
}

// It ends by itself after a few seconds, so a test that fails to stop it leaves nothing behind.
const workAWhile = "for i in $(seq 40); do sleep 0.05; done\n";

/**
 * A Codex whose launcher starts the real program and passes on a request to stop, but can't pass on
 * a kill, like the one from npm. `real` is what the real program does once it has started.
 */
function installLaunchedCodex(dir: string, real: string) {
  const pid = join(dir, "real.pid");
  const program = join(dir, "real");
  writeFileSync(program, `#!/bin/sh\n${real.replace("STARTED", () => `echo $$ > "${pid}"`)}\n`, {
    mode: 0o700,
  });
  writeFileSync(
    join(dir, "codex"),
    `#!/bin/sh\n${answeringVersion}"${program}" &\nreal=$!\ntrap 'kill -TERM $real' TERM\nwait $real\nwait $real\n`,
    { mode: 0o700 },
  );
  vi.stubEnv("PATH", `${dir}:/usr/bin:/bin`);
  const isRunning = () => signalled(Number(readFileSync(pid, "utf8")), 0);
  onTestFinished(() => {
    if (existsSync(pid)) signalled(Number(readFileSync(pid, "utf8")), "SIGKILL");
  });
  return {
    started: () => vi.waitFor(() => expect(readFileSync(pid, "utf8")).toMatch(/\d+\n/), 5000),
    isRunning,
  };
}

const endless = "STARTED\nwhile :; do sleep 0.05; done";
const ignoringRequests = `trap '' TERM\n${endless}`;
const stoppingSlowly = `trap 'sleep 0.3; exit' TERM\n${endless}`;

function signalled(pid: number, signal: NodeJS.Signals | 0) {
  try {
    return process.kill(pid, signal);
  } catch {
    return false;
  }
}

test("an Analysis says when its analyst begins to draft and to check", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "analyst-test-"));
  installCodex(dir.path);
  const phases: string[] = [];

  await analyze(input, analysts.codex, { onPhase: (phase) => phases.push(phase) });

  expect(phases).toEqual(["drafting", "checking"]);
});

test("a phase begins only once its session has the prompt", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "analyst-test-"));
  installCodex(dir.path, { goneOnceDrafted: true });
  const phases: string[] = [];

  await expect(
    analyze(input, analysts.codex, { onPhase: (phase) => phases.push(phase) }),
  ).rejects.toMatchObject({ reason: "missing" });

  expect(phases).toEqual(["drafting"]);
});

test("a session that reaches its time limit is stopped, and says that it ran out of time", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "analyst-test-"));
  const stopped = join(dir.path, "stopped");
  const codex = installLaunchedCodex(dir.path, `trap ': > "${stopped}"; exit 0' TERM\n${endless}`);
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });

  const analysis = analyze(input);
  await codex.started();
  vi.advanceTimersByTime(sessionMinutes * 60_000);

  await expect(analysis).rejects.toMatchObject({
    message: "Codex analysis failed (timed out)",
    reason: "timedOut",
  });
  // Killing the launcher would have left the program at work.
  expect(existsSync(stopped)).toBe(true);
});

test("an analyst that ignores the request to stop is killed soon after", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "analyst-test-"));
  const started = join(dir.path, "started");
  const finished = join(dir.path, "finished");
  writeFileSync(
    join(dir.path, "codex"),
    `#!/bin/sh\n${answeringVersion}trap '' TERM\n: > "${started}"\n${workAWhile}: > "${finished}"\n`,
    { mode: 0o700 },
  );
  vi.stubEnv("PATH", `${dir.path}:/usr/bin:/bin`);
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });

  const analysis = analyze(input);
  await vi.waitFor(() => expect(existsSync(started)).toBe(true), 5000);
  vi.advanceTimersByTime(sessionMinutes * 60_000 + 5_000);

  await expect(analysis).rejects.toMatchObject({ reason: "timedOut" });
  expect(existsSync(finished)).toBe(false);
});

test("an analyst that ignores a request to stop is killed, with what it started", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "analyst-test-"));
  const codex = installLaunchedCodex(dir.path, ignoringRequests);
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  const stop = new AbortController();

  const analysis = analyze(input, analysts.codex, { signal: stop.signal });
  await codex.started();
  stop.abort();
  vi.advanceTimersByTime(5000);

  await expect(analysis).rejects.toMatchObject({ reason: "stopped" });
  // The system takes a moment to clear away a process that was killed.
  await expect.poll(codex.isRunning, { timeout: 4000 }).toBe(false);
});

test("an analyst can be stopped even if something it left behind holds its output open", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "analyst-test-"));
  const leave = `require("node:child_process").spawn("sleep", ["10"], { detached: true, stdio: "inherit" }).unref()`;
  const codex = installLaunchedCodex(
    dir.path,
    `"${process.execPath}" -e '${leave}'\nSTARTED\nexit 0`,
  );
  const stop = new AbortController();

  const analysis = analyze(input, analysts.codex, { signal: stop.signal });
  await codex.started();
  await expect.poll(codex.isRunning).toBe(false);
  stop.abort();

  await expect(analysis).rejects.toMatchObject({ reason: "stopped" });
});

test("whoever interrupts an Analysis waits until its analyst is gone, and its files with it", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "analyst-test-"));
  const codex = installLaunchedCodex(dir.path, stoppingSlowly);
  using temporary = mkdtempDisposableSync(join(tmpdir(), "analyst-files-"));
  vi.stubEnv("TMPDIR", temporary.path);
  const request = {
    analyst: "codex",
    agentHome: undefined,
    hidden: [],
    question: undefined,
  } as const;

  const analysis = Effect.runFork(analyzeSessions([], request));
  await codex.started();
  expect(readdirSync(temporary.path)).not.toEqual([]);
  await Effect.runPromise(Fiber.interrupt(analysis));

  expect(codex.isRunning()).toBe(false);
  expect(readdirSync(temporary.path)).toEqual([]);
});

/** Arguments for a Node process that analyzes, and prints why it failed. */
function analysisScript(before = "") {
  const analysis = pathToFileURL(join(import.meta.dirname, "../index.ts")).href;
  const script = `
    import { closeSync, openSync } from "node:fs";
    import { analyze, findingsRequest } from "${analysis}";
    ${before}
    const records = findingsRequest({ reply: "" });
    await analyze({ brief: "", goal: "", recordGuide: "", ...records }).catch((error) =>
      console.log(error.message),
    );`;
  return ["--input-type=module-typescript", "-e", script];
}

// Node reports this failure without giving the process any streams, or saying that it closed.
test("an analyst that can't start because too many files are open fails only its own Analysis", () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "analyst-test-"));
  installCodex(dir.path);
  const fill = `
    const open = [];
    try { for (;;) open.push(openSync("/dev/null")); } catch {}
    for (const file of open.slice(-4)) closeSync(file);`;

  const friction = spawnSync(
    "/bin/sh",
    ["-c", 'ulimit -n 200; exec "$@"', "sh", process.execPath, ...analysisScript(fill)],
    { encoding: "utf8", timeout: 4000 },
  );

  expect(friction.stdout).toBe("Codex analysis failed (exit EMFILE)\n");
});

test("an answer that is still being passed on when the analyst ends isn't lost", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "analyst-test-"));
  writeFileSync(
    join(dir.path, "codex"),
    `#!/bin/sh\n${answeringVersion}echo '{"findings":[]}' > analysis.json\n(sleep 0.2; echo '${JSON.stringify(completed)}') &\n`,
    { mode: 0o700 },
  );
  vi.stubEnv("PATH", `${dir.path}:/usr/bin:/bin`);

  await expect(analyze(input)).resolves.toMatchObject({ analysis: { findings: [] } });
});

// Nothing can run when a process is killed, so something else has to notice that it's gone.
test("an analyst ends with the process that started it, however that ends", async () => {
  const dir = mkdtempDisposableSync(join(tmpdir(), "analyst-test-"));
  const codex = installLaunchedCodex(dir.path, endless);
  const temporary = join(dir.path, "temporary");
  mkdirSync(temporary);
  const env = { ...process.env, TMPDIR: temporary };
  const friction = spawn(process.execPath, analysisScript(), { env });
  // Nobody removes the files of a process that was killed, or can list what holds them.
  onTestFinished(() => {
    for (const name of readdirSync(temporary)) chmodSync(join(temporary, name), 0o700);
    dir.remove();
  });
  await codex.started();

  friction.kill("SIGKILL");

  // The system takes a moment to clear away a process that was killed.
  await expect.poll(codex.isRunning, { timeout: 4000 }).toBe(false);
});

// The system ends a process that uses too much memory this way. More time wouldn't have helped.
test("a session that something else ends doesn't say that it ran out of time", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "analyst-test-"));
  const started = join(dir.path, "started");
  installEndlessCodex(dir.path, started);

  const analysis = analyze(input);
  await vi.waitFor(() => expect(existsSync(`${started}.pid`)).toBe(true), 5000);
  process.kill(Number(readFileSync(`${started}.pid`, "utf8")), "SIGKILL");

  await expect(analysis).rejects.toMatchObject({
    message: "Codex analysis failed (ended by SIGKILL)",
    reason: "stopped",
  });
});

test("an analyst that isn't installed leaves no time limit running", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "analyst-test-"));
  vi.stubEnv("PATH", dir.path);
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });

  await expect(analyze(input)).rejects.toMatchObject({ reason: "missing" });

  expect(vi.getTimerCount()).toBe(0);
});

test("stopping an analyst that isn't installed leaves nothing waiting for it", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "analyst-test-"));
  vi.stubEnv("PATH", dir.path);
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  const signal = AbortSignal.abort();

  await expect(analyze(input, analysts.codex, { signal })).rejects.toMatchObject({
    reason: "stopped",
  });

  expect(vi.getTimerCount()).toBe(0);
  expect(getEventListeners(signal, "abort")).toHaveLength(0);
});
