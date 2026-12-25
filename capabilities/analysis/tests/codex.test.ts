import { mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test, vi } from "vite-plus/test";
import { analyze, findingsRequest } from "../index.ts";
import { analysisCiting, completed, failedTurns, installCodex } from "../testing.ts";

afterEach(() => vi.unstubAllEnvs());

const input = {
  brief: "Study note taking.",
  goal: "Can people verify a save?",
  recordGuide: "reply is the full response.",
  ...findingsRequest({ request: "Save a note", reply: "Note saved" }),
};

async function invokeCodex() {
  using dir = mkdtempDisposableSync(join(tmpdir(), "analyst-test-"));
  const codex = installCodex(dir.path);
  await analyze(input);
  return { ...codex.invocation(), workspaceExists: codex.workspaceExists() };
}

test("Codex works in a directory with only the Records and the schema", async () => {
  expect(await invokeCodex()).toMatchObject({
    files: ["analysis.schema.json", "records.json"],
    records: input.records,
    schema: { additionalProperties: false, required: ["findings"] },
  });
});

test("the working directory is removed after the Analysis", async () => {
  expect(await invokeCodex()).toHaveProperty("workspaceExists", false);
});

test("Codex writes temporary files where no other session can find them", async () => {
  const invocation = await invokeCodex();

  expect(invocation).toHaveProperty("temporaryFiles", []);
  expect(invocation).toHaveProperty("temporary", expect.stringContaining("friction-analysis-tmp-"));
});

test("Codex can only read files", async () => {
  expect(await invokeCodex()).toHaveProperty("sandbox", "read-only");
});

test("each Analysis is a fresh session without the developer's Codex settings", async () => {
  expect(await invokeCodex()).toHaveProperty(
    "args",
    expect.arrayContaining(["exec", "--ephemeral", "--ignore-user-config", "--json"]),
  );
});

test("Codex analyzes with its everyday model, the counterpart of Claude Code's", async () => {
  expect(await invokeCodex()).toHaveProperty(
    "args",
    expect.arrayContaining(["--model", "gpt-6.2-sol"]),
  );
});

test("Codex doesn't inherit unrelated environment variables", async () => {
  vi.stubEnv("UNRELATED_TEST_VARIABLE", "unrelated");

  expect(await invokeCodex()).not.toHaveProperty("unrelated");
});

test("the prompt explains the Analysis and leaves the Records in their file", async () => {
  const { prompt } = await invokeCodex();

  expect(prompt).toContain(input.brief);
  expect(prompt).toContain(input.goal);
  expect(prompt).toContain(input.recordGuide);
  expect(prompt).toContain("records.json");
  expect(prompt).not.toContain(input.records.reply);
});

test("a Claim about every Run needs a citation from each of them", async () => {
  const { prompt } = await invokeCodex();

  expect(prompt).toContain("cite a Record from each Run that establishes it, not an example");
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

test("Codex analyzes unless another analyst is chosen", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "analyst-test-"));
  installCodex(dir.path);

  expect(await analyze(input)).toHaveProperty("origin", "Codex CLI");
});
