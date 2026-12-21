import { mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test, vi } from "vite-plus/test";
import { analyze, discoverFindings } from "./index.ts";
import { analysisCiting, completed, failedTurns, installCodex } from "./testing.ts";

afterEach(() => vi.unstubAllEnvs());

const input = {
  brief: "Study note taking.",
  goal: "Can people verify a save?",
  recordGuide: "reply is the full response.",
  ...discoverFindings({ request: "Save a note", reply: "Note saved" }),
};

test("Codex receives only the brief, Records and schema in a fresh read-only session", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "analyst-test-"));
  vi.stubEnv("UNRELATED_TEST_VARIABLE", "unrelated");
  const codex = installCodex(dir.path);

  await analyze(input);

  const invocation = codex.invocation();
  expect(invocation).toMatchObject({
    files: ["analysis.schema.json", "records.json"],
    records: input.records,
    schema: { additionalProperties: false, required: ["findings"] },
  });
  expect(invocation).not.toHaveProperty("unrelated");
  expect(invocation).toHaveProperty(
    "args",
    expect.arrayContaining([
      "exec",
      "--ephemeral",
      "--ignore-user-config",
      "--json",
      "--output-schema",
    ]),
  );
  expect(invocation).toHaveProperty("args", expect.arrayContaining(["--sandbox"]));
  expect(invocation).toHaveProperty("sandbox", "read-only");
  expect(invocation).toHaveProperty("prompt", expect.stringContaining(input.goal));
  expect(invocation).toHaveProperty("prompt", expect.stringContaining(input.recordGuide));
  expect(invocation).toHaveProperty("prompt", expect.stringContaining("records.json"));
  expect(invocation).toHaveProperty("prompt", expect.not.stringContaining(input.records.reply));
  expect(codex.workspaceExists()).toBe(false);
});

test("analyze validates citations against the supplied Records and returns the session trace", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "analyst-test-"));
  const expected = analysisCiting("reply", "The system confirmed the save.");
  const codex = installCodex(dir.path, { result: JSON.stringify(expected) });

  const { analysis, trace } = await analyze(input);

  expect(analysis).toEqual(expected);
  expect(trace.prompt).toEqual(codex.invocation().prompt);
  expect(trace.events).toEqual([completed]);
  expect(trace.elapsedMs).toBeGreaterThanOrEqual(0);
});

test("explains how to resolve a missing executable", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "analyst-test-"));
  vi.stubEnv("PATH", dir.path);

  await expect(analyze(input)).rejects.toThrow(/^Install Codex CLI to generate an analysis\.$/);
});

test.each(failedTurns)(
  "cleans up without leaking diagnostics after %s",
  async (_case, reply, message) => {
    using dir = mkdtempDisposableSync(join(tmpdir(), "analyst-test-"));
    const codex = installCodex(dir.path, reply);

    await expect(analyze(input)).rejects.toThrow(message);
    expect(codex.workspaceExists()).toBe(false);
  },
);
