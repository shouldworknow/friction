import { getEventListeners } from "node:events";
import { existsSync, mkdtempDisposableSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test, vi } from "vite-plus/test";
import { sessionMinutes } from "../core/analysts.ts";
import { sessionFindingsRequest } from "../core/session-findings.ts";
import { analyze, analysts, findingsRequest } from "../index.ts";
import { installCodex } from "../testing.ts";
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
 * A Codex as npm installs it for an older Node: a launcher that starts the real program with its
 * own output, and passes a request to stop on to it. The program says when it has started and when
 * it was stopped.
 */
function installLaunchedCodex(dir: string, started: string, stopped: string) {
  const program = join(dir, "codex-program");
  writeFileSync(
    program,
    `#!/bin/sh\ntrap ': > "${stopped}"; exit 0' TERM\n: > "${started}"\n${workAWhile}`,
    { mode: 0o700 },
  );
  writeFileSync(
    join(dir, "codex"),
    `#!/bin/sh\n${answeringVersion}trap 'kill $!' TERM\n"${program}" &\nwait $!\n`,
    { mode: 0o700 },
  );
  vi.stubEnv("PATH", `${dir}:/usr/bin:/bin`);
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
  const started = join(dir.path, "started");
  const stopped = join(dir.path, "stopped");
  installLaunchedCodex(dir.path, started, stopped);
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });

  const analysis = analyze(input);
  await vi.waitFor(() => expect(existsSync(started)).toBe(true), 5000);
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
