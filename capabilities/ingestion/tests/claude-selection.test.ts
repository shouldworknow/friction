import { mkdirSync, mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { expect, test, vi } from "vite-plus/test";
import { readClaudeTranscript } from "../integrations/claude-selection.ts";
import { SelectionError } from "../integrations/transcript-file.ts";

const sessionId = "019ae9bb-c725-73fc-9d79-eab51264b182";
const bySession = { type: "session", sessionId } as const;
const transcript = `{"type":"mode"}\n${JSON.stringify({ type: "user", sessionId })}\n`;
const saved = `projects/-home-dev-harbor/${sessionId}.jsonl`;

function openClaudeHome(files: Record<string, string> = {}) {
  const directory = mkdtempDisposableSync(join(tmpdir(), "friction-claude-"));
  const pathTo = (name: string) => join(directory.path, name);
  for (const [name, contents] of Object.entries(files)) {
    mkdirSync(dirname(pathTo(name)), { recursive: true });
    writeFileSync(pathTo(name), contents);
  }
  return {
    path: directory.path,
    pathTo,
    read: (id = sessionId) =>
      readClaudeTranscript({ type: "session", sessionId: id }, directory.path),
    [Symbol.dispose]: () => directory.remove(),
  };
}

test.for([sessionId, sessionId.toUpperCase()])("a session is found by its ID, %s", async (id) => {
  using home = openClaudeHome({ [saved]: transcript });

  expect(await home.read(id)).toBe(transcript);
});

test("a transcript can be selected by path", async () => {
  using home = openClaudeHome({ "export.jsonl": transcript });

  const path = home.pathTo("export.jsonl");

  expect(await readClaudeTranscript({ type: "file", path })).toBe(transcript);
});

test.for([
  {
    setting: "names a directory",
    directory: "custom",
    config: (home: string) => join(home, "custom"),
  },
  { setting: "is empty", directory: ".claude", config: () => "" },
])("when CLAUDE_CONFIG_DIR $setting, sessions are found there", async (example, context) => {
  using home = openClaudeHome({ [`${example.directory}/${saved}`]: transcript });
  vi.stubEnv("HOME", home.path);
  vi.stubEnv("CLAUDE_CONFIG_DIR", example.config(home.path));
  context.onTestFinished(() => {
    vi.unstubAllEnvs();
  });

  expect(await readClaudeTranscript(bySession)).toBe(transcript);
});

test("a subagent's transcript isn't the session's", async () => {
  const subagent = `projects/-home-dev-harbor/${sessionId}/subagents/agent-${sessionId}.jsonl`;
  using home = openClaudeHome({ [saved]: transcript, [subagent]: "unrelated" });

  expect(await home.read()).toBe(transcript);
});

test("a copy in another project makes the session ambiguous", async () => {
  using home = openClaudeHome({
    [saved]: transcript,
    [saved.replace("harbor", "orbit")]: transcript,
  });

  await expect(home.read()).rejects.toThrow(
    new SelectionError("Multiple matching Claude Code sessions found. Provide a transcript path."),
  );
});

test("a missing session is reported without naming the directory", async () => {
  using home = openClaudeHome();

  await expect(home.read()).rejects.toThrow(
    new SelectionError("No matching Claude Code session found. Provide a transcript path."),
  );
});

test("a file that holds another session is refused without quoting it", async () => {
  using home = openClaudeHome({ [saved]: transcript.replace(sessionId, crypto.randomUUID()) });

  await expect(home.read()).rejects.toThrow(
    /^Claude Code transcript metadata does not match the selected session\.$/,
  );
});
