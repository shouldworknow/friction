import { existsSync, mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test, vi } from "vite-plus/test";
import { analyze, analysts, findingsRequest } from "../index.ts";
import { installCodex } from "../testing.ts";
import { analystPrompt, verificationPrompt } from "../operations/analyst-prompt.ts";

afterEach(() => vi.unstubAllEnvs());

const input = {
  brief: "Study note taking.",
  goal: "Can people verify a save?",
  recordGuide: "reply is the full response.",
  ...findingsRequest({ request: "Save a note", reply: "Note saved" }),
};

test("the analyst compares Runs unless the Records came another way", () => {
  const sessions = { ...input, unit: { one: "session", every: "sessions" } };

  expect(analystPrompt(input)).toContain("For each Run, compare what the actor told");
  expect(analystPrompt(sessions)).toContain("For each session, compare what the actor told");
  expect(analystPrompt(sessions)).toContain("for the sessions it applies to");
  expect(verificationPrompt(sessions)).toContain("about every session or no session");
  expect(`${analystPrompt(sessions)}${verificationPrompt(sessions)}`).not.toMatch(/\bRuns?\b/);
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
  await vi.waitFor(() => expect(existsSync(started)).toBe(true));
  stop.abort();

  // The Analysis ends only once the analyst has, after a chance to stop what it started.
  await expect(analysis).rejects.toThrow(/^Codex analysis failed \(timed out or interrupted\)$/);
  expect(existsSync(stopped)).toBe(true);
});
