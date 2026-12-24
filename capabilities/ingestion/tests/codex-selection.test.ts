import { mkdirSync, mkdtempDisposableSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test, vi } from "vite-plus/test";
import { CodexSelectionError, readCodexTranscript } from "../integrations/codex-selection.ts";

const sessionId = "019ae9bb-c725-73fc-9d79-eab51264b182";
const transcript = JSON.stringify({ type: "session_meta", payload: { id: sessionId } }) + "\r\n";

test("reads the explicitly selected transcript without changing line endings", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-codex-"));
  const path = join(data.path, "export.jsonl");
  writeFileSync(path, transcript);
  await expect(readCodexTranscript({ type: "file", path }, data.path)).resolves.toBe(transcript);
});

test("requires an absolute path to a readable regular file", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-codex-"));
  const file = join(data.path, "export.jsonl");
  const link = join(data.path, "linked.jsonl");
  writeFileSync(file, transcript);
  symlinkSync(file, link);
  for (const path of ["relative.jsonl", data.path, link, join(data.path, "missing.jsonl")]) {
    await expect(readCodexTranscript({ type: "file", path }, data.path)).rejects.toThrow(
      "Provide an absolute path to a readable, regular Codex transcript file.",
    );
  }
});

test("rejects malformed UTF-8 instead of silently replacing bytes", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-codex-"));
  const path = join(data.path, "incomplete.jsonl");
  writeFileSync(path, Buffer.from([0xc3]));
  await expect(readCodexTranscript({ type: "file", path }, data.path)).rejects.toThrow("UTF-8");
});

function rollout(home: string, day = "21") {
  const directory = join(home, "sessions", "2026", "12", day);
  mkdirSync(directory, { recursive: true });
  return join(directory, `rollout-2026-12-${day}T08-00-00-${sessionId}.jsonl`);
}

test("an empty CODEX_HOME still uses the default session directory", async ({ onTestFinished }) => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-codex-"));
  vi.stubEnv("HOME", data.path);
  vi.stubEnv("CODEX_HOME", "");
  onTestFinished(() => {
    vi.unstubAllEnvs();
  });
  writeFileSync(rollout(join(data.path, ".codex")), transcript);
  await expect(readCodexTranscript({ type: "session", sessionId })).resolves.toBe(transcript);
});

test("locates just the selected rollout in the Codex home by exact session ID", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-codex-"));
  writeFileSync(rollout(data.path), transcript);
  writeFileSync(join(data.path, "sessions", `backup-${sessionId}.jsonl`), "unrelated");
  writeFileSync(rollout(data.path, "20").replace(sessionId, sessionId + "a"), "unrelated");
  await expect(readCodexTranscript({ type: "session", sessionId }, data.path)).resolves.toBe(
    transcript,
  );
  await expect(
    readCodexTranscript({ type: "session", sessionId: sessionId.toUpperCase() }, data.path),
  ).resolves.toBe(transcript);
});

test("resolves a reverted rollout by conversation ID and rejects an ambiguous original", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-codex-"));
  const original = rollout(data.path);
  const rolloutId = "019ae9bb-c725-73fc-9d79-eab51264b183";
  const reverted = original.replace(".jsonl", "_" + rolloutId + ".jsonl");
  writeFileSync(reverted, transcript);
  await expect(readCodexTranscript({ type: "session", sessionId }, data.path)).resolves.toBe(
    transcript,
  );
  await expect(
    readCodexTranscript({ type: "session", sessionId: rolloutId }, data.path),
  ).rejects.toThrow("No matching Codex session found.");
  writeFileSync(original, transcript + "old");
  await expect(readCodexTranscript({ type: "session", sessionId }, data.path)).rejects.toThrow(
    "Multiple matching Codex sessions found.",
  );
  await expect(readCodexTranscript({ type: "file", path: reverted }, data.path)).resolves.toBe(
    transcript,
  );
});

test("compressed rollouts require an uncompressed file and still count toward ambiguity", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-codex-"));
  const path = rollout(data.path, "20") + ".zst";
  writeFileSync(path, Buffer.from([0x28, 0xb5, 0x2f, 0xfd]));
  for (const selection of [
    { type: "file", path },
    { type: "session", sessionId },
  ] as const) {
    await expect(readCodexTranscript(selection, data.path)).rejects.toThrow(
      "Provide an uncompressed JSONL transcript.",
    );
  }
  writeFileSync(rollout(data.path), transcript);
  await expect(readCodexTranscript({ type: "session", sessionId }, data.path)).rejects.toThrow(
    "Multiple matching Codex sessions found.",
  );
});

test("distinguishes a partial ID, missing session and ambiguous rollouts without disclosing paths", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-codex-"));
  await expect(
    readCodexTranscript({ type: "session", sessionId: sessionId.slice(-12) }, data.path),
  ).rejects.toThrow("Provide the full Codex session UUID.");
  await expect(readCodexTranscript({ type: "session", sessionId }, data.path)).rejects.toThrow(
    new CodexSelectionError("No matching Codex session found. Provide a transcript path."),
  );
  writeFileSync(rollout(data.path), transcript);
  writeFileSync(rollout(data.path, "20"), transcript);
  await expect(readCodexTranscript({ type: "session", sessionId }, data.path)).rejects.toThrow(
    "Multiple matching Codex sessions found. Provide a transcript path.",
  );
});

test("reports an unreadable sessions directory without exposing its name", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-codex-"));
  writeFileSync(join(data.path, "sessions"), "this should have been a directory");
  await expect(readCodexTranscript({ type: "session", sessionId }, data.path)).rejects.toThrow(
    new CodexSelectionError("Cannot search Codex sessions. Provide a transcript path."),
  );
});

test("requires a matching session_meta header and keeps its contents private on failure", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-codex-"));
  for (const header of [
    transcript.replace(sessionId, "019ae9bb-c725-73fc-9d79-eab51264b183"),
    transcript.replace("session_meta", "event_msg"),
    "private invalid JSON",
  ]) {
    writeFileSync(rollout(data.path), header);
    await expect(readCodexTranscript({ type: "session", sessionId }, data.path)).rejects.toThrow(
      /^Codex transcript metadata does not match the selected session\.$/,
    );
  }
});
