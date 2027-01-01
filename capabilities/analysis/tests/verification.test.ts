import { mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test, vi } from "vite-plus/test";
import { analysts } from "../operations/analysts.ts";
import { analyze } from "../operations/analyze.ts";
import { sessionFindingsRequest } from "../core/session-findings.ts";
import { analysisCiting, completed, installCodex } from "../testing.ts";

afterEach(() => vi.unstubAllEnvs());

const input = {
  brief: "Study note taking.",
  goal: "Can people verify a save?",
  recordGuide: "reply is the full response.",
  ...sessionFindingsRequest({ request: "Save a note", reply: "Note saved" }),
};
const draft = analysisCiting("reply", "Every save was confirmed.");
const verified = analysisCiting("reply", "The one save was confirmed.");

async function verify(reply = verified) {
  using dir = mkdtempDisposableSync(join(tmpdir(), "analyst-test-"));
  const codex = installCodex(dir.path, {
    result: JSON.stringify(draft),
    verified: JSON.stringify(reply),
  });
  const result = await analyze(input, analysts.codex);
  return { ...result, drafting: codex.invocation(), verification: codex.verification() };
}

test("a second session checks the draft against the same Records", async () => {
  const { verification } = await verify();

  expect(verification).toMatchObject({
    files: ["analysis.schema.json", "draft.json", "records.json"],
    draft,
    records: input.records,
  });
});

test("the Analysis is what the check returns, not the draft", async () => {
  expect(await verify()).toHaveProperty("analysis", verified);
});

test("the check rereads each message a Claim describes and narrows what the Records don't support", async () => {
  const { prompt } = (await verify()).verification;

  expect(prompt).toContain("reread that message before accepting them");
  expect(prompt).toContain("correct it or narrow it to what they show");
  expect(prompt).toContain(input.goal);
  expect(prompt).toContain(input.recordGuide);
});

test("the check cites Records under the same rules as the draft", async () => {
  const { prompt } = (await verify()).verification;

  expect(prompt).toContain("one ID per entry, without combining IDs or inventing ranges");
});

test("a checked Analysis must still cite only the supplied Records", async () => {
  await expect(verify(analysisCiting("unknown", "Unverifiable."))).rejects.toThrow(
    /^Unknown Evidence reference: unknown$/,
  );
});

test("the check can repair a draft that cites a Record that doesn't exist", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "analyst-test-"));
  const invented = analysisCiting("R5.L74-75", "Every save was confirmed.");
  const codex = installCodex(dir.path, {
    result: JSON.stringify(invented),
    verified: JSON.stringify(verified),
  });

  expect(await analyze(input, analysts.codex)).toHaveProperty("analysis", verified);
  expect(codex.verification()).toHaveProperty("draft", invented);
});

test("the trace keeps both sessions and the draft", async () => {
  const { trace, drafting, verification } = await verify();

  expect(trace.draft).toEqual({ prompt: drafting.prompt, events: [completed], candidate: draft });
  expect(trace.verification).toEqual({ prompt: verification.prompt, events: [completed] });
  expect(trace.elapsedMs).toBeGreaterThanOrEqual(0);
});
