import { constants } from "node:buffer";
import {
  mkdirSync,
  mkdtempDisposableSync,
  symlinkSync,
  truncateSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { expect, test, vi } from "vite-plus/test";
import {
  CodexSelectionError,
  readCodexTranscript,
  type CodexSelection,
} from "./codex-selection.ts";

const sessionId = "019ae9bb-c725-73fc-9d79-eab51264b182";
const rolloutId = "019ae9bb-c725-73fc-9d79-eab51264b183";
const bySession = { type: "session", sessionId } as const;
const transcript = `${JSON.stringify({ type: "session_meta", payload: { id: sessionId } })}\r\n`;

const rollout = `sessions/2026/12/21/rollout-2026-12-21T08-00-00-${sessionId}.jsonl`;
const secondRollout = `sessions/2026/12/20/rollout-2026-12-20T08-00-00-${sessionId}.jsonl`;
const reverted = rollout.replace(".jsonl", `_${rolloutId}.jsonl`);

function openCodexHome(files: Record<string, string | Buffer> = {}) {
  const directory = mkdtempDisposableSync(join(tmpdir(), "friction-codex-"));
  const pathTo = (name: string) => join(directory.path, name);
  for (const [name, contents] of Object.entries(files)) {
    mkdirSync(dirname(pathTo(name)), { recursive: true });
    writeFileSync(pathTo(name), contents);
  }
  return {
    path: directory.path,
    pathTo,
    read: (selection: CodexSelection) => readCodexTranscript(selection, directory.path),
    readFile: (name: string) =>
      readCodexTranscript({ type: "file", path: pathTo(name) }, directory.path),
    [Symbol.dispose]: () => directory.remove(),
  };
}

test("a transcript selected by path is read without changing its line endings", async () => {
  using home = openCodexHome({ "export.jsonl": transcript });

  expect(await home.readFile("export.jsonl")).toBe(transcript);
});

const unreadablePath = "Provide an absolute path to a readable, regular Codex transcript file.";

test("a relative path is refused", async () => {
  using home = openCodexHome({ "export.jsonl": transcript });
  const path = relative(process.cwd(), home.pathTo("export.jsonl"));

  await expect(home.read({ type: "file", path })).rejects.toThrow(unreadablePath);
});

test.for(["", "missing.jsonl", "linked.jsonl"])(
  "a path to something other than a regular file is refused (%j)",
  async (name) => {
    using home = openCodexHome({ "export.jsonl": transcript });
    symlinkSync(home.pathTo("export.jsonl"), home.pathTo("linked.jsonl"));

    await expect(home.readFile(name)).rejects.toThrow(unreadablePath);
  },
);

test("a transcript that isn't UTF-8 is refused", async () => {
  using home = openCodexHome({ "export.jsonl": Buffer.from([0xc3]) });

  await expect(home.readFile("export.jsonl")).rejects.toThrow("Expected a UTF-8 Codex transcript.");
});

test("a transcript too long to hold as text is reported as too large", async () => {
  using home = openCodexHome({ "export.jsonl": transcript });
  truncateSync(home.pathTo("export.jsonl"), constants.MAX_STRING_LENGTH + 1);

  await expect(home.readFile("export.jsonl")).rejects.toThrow("too large to import");
});

test("an empty CODEX_HOME still uses the default directory", async ({ onTestFinished }) => {
  using home = openCodexHome({ [`.codex/${rollout}`]: transcript });
  vi.stubEnv("HOME", home.path);
  vi.stubEnv("CODEX_HOME", "");
  onTestFinished(() => {
    vi.unstubAllEnvs();
  });

  expect(await readCodexTranscript(bySession)).toBe(transcript);
});

test.for([sessionId, sessionId.toUpperCase()])("a session is found by its ID, %s", async (id) => {
  using home = openCodexHome({ [rollout]: transcript });

  expect(await home.read({ type: "session", sessionId: id })).toBe(transcript);
});

test("files that only resemble the session's are ignored", async () => {
  using home = openCodexHome({
    [rollout]: transcript,
    [`sessions/backup-${sessionId}.jsonl`]: "unrelated",
    [secondRollout.replace(sessionId, `${sessionId}a`)]: "unrelated",
  });

  expect(await home.read(bySession)).toBe(transcript);
});

test("a reverted session is found by its conversation ID", async () => {
  using home = openCodexHome({ [reverted]: transcript });

  expect(await home.read(bySession)).toBe(transcript);
});

test("a reverted session isn't found by its rollout ID", async () => {
  using home = openCodexHome({ [reverted]: transcript });

  await expect(home.read({ type: "session", sessionId: rolloutId })).rejects.toThrow(
    "No matching Codex session found.",
  );
});

test.for([
  { other: "from another day", name: secondRollout },
  { other: "left by a revert", name: reverted },
  { other: "that is compressed", name: `${secondRollout}.zst` },
])("a second file $other makes the session ambiguous", async ({ name }) => {
  using home = openCodexHome({ [rollout]: transcript, [name]: transcript });

  await expect(home.read(bySession)).rejects.toThrow(
    new CodexSelectionError("Multiple matching Codex sessions found. Provide a transcript path."),
  );
});

test("a path selects one of several files for the same session", async () => {
  using home = openCodexHome({ [rollout]: `${transcript}old`, [reverted]: transcript });

  expect(await home.readFile(reverted)).toBe(transcript);
});

const compressed = { [`${rollout}.zst`]: Buffer.from([0x28, 0xb5, 0x2f, 0xfd]) };
const uncompressFirst = "Provide an uncompressed JSONL transcript.";

test("a compressed transcript selected by path is refused", async () => {
  using home = openCodexHome(compressed);

  await expect(home.readFile(`${rollout}.zst`)).rejects.toThrow(uncompressFirst);
});

test("a compressed transcript selected by session ID is refused", async () => {
  using home = openCodexHome(compressed);

  await expect(home.read(bySession)).rejects.toThrow(uncompressFirst);
});

test("part of a session ID is refused", async () => {
  using home = openCodexHome({ [rollout]: transcript });

  await expect(home.read({ type: "session", sessionId: sessionId.slice(-12) })).rejects.toThrow(
    "Provide the full Codex session UUID.",
  );
});

test("a missing session is reported without naming the directory", async () => {
  using home = openCodexHome();

  await expect(home.read(bySession)).rejects.toThrow(
    new CodexSelectionError("No matching Codex session found. Provide a transcript path."),
  );
});

test("a sessions directory that can't be searched is reported without naming it", async () => {
  using home = openCodexHome({ sessions: "a file instead of a directory" });

  await expect(home.read(bySession)).rejects.toThrow(
    new CodexSelectionError("Cannot search Codex sessions. Provide a transcript path."),
  );
});

test.for([
  { header: "of another session", contents: transcript.replace(sessionId, rolloutId) },
  { header: "of another type", contents: transcript.replace("session_meta", "event_msg") },
  { header: "that isn't JSON", contents: "private invalid JSON" },
])("a file with a header $header is refused without quoting it", async ({ contents }) => {
  using home = openCodexHome({ [rollout]: contents });

  await expect(home.read(bySession)).rejects.toThrow(
    /^Codex transcript metadata does not match the selected session\.$/,
  );
});
