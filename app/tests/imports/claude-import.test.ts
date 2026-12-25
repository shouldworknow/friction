import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { prepareScanner } from "@friction/ingestion/testing";
import { afterEach, beforeAll, expect, test, vi } from "vite-plus/test";
import { openImports } from "../../testing/import-reviews.ts";

let server: Awaited<ReturnType<typeof openImports>>;

beforeAll(async () => {
  await prepareScanner();
  server = await openImports();

  return () => server[Symbol.asyncDispose]();
}, 90_000);

afterEach(() => vi.unstubAllEnvs());

const sessionId = "5c1d9a52-8f0e-4b7a-9a3c-2f6f1f0f7b11";

const entries = [
  { type: "user", promptId: "one", message: { content: "Find it with password=private-secret" } },
  {
    type: "assistant",
    message: {
      id: "first",
      stop_reason: "tool_use",
      content: [{ type: "tool_use", id: "call", name: "mcp__harbor__find", input: { page: 1 } }],
    },
  },
  {
    type: "user",
    promptId: "one",
    message: { content: [{ type: "tool_result", tool_use_id: "call", content: "Found HAR-7" }] },
  },
  {
    type: "assistant",
    message: {
      id: "second",
      stop_reason: "end_turn",
      content: [{ type: "text", text: "HAR-7 it is" }],
    },
  },
];

const transcript = entries.map((entry) => JSON.stringify({ sessionId, ...entry })).join("\n");

test("a Claude Code session is reviewed, masked and saved as a Source", async () => {
  const project = await server.createProject();
  project.write(transcript);

  const { screens, output } = await project.importFrom("claude", ["r", "save"]);

  expect(screens[0]).toMatch(new RegExp(`Claude session +${sessionId}\nMCP servers +harbor\n`));
  expect(screens[1]).toContain("password=[REDACTED]");
  expect(output).toContain("Saved 4 Records");
  const sources = await project.cli("sources", "list");
  expect(sources).toMatch(
    new RegExp(`4 Records · [\\d,]+ characters\n +Claude session +${sessionId}`),
  );
  expect([...screens, output, sources].join("")).not.toContain("private-secret");
});

test.for([
  { setting: "names a directory", name: "custom", config: (home: string) => home },
  { setting: "is empty", name: ".claude", config: () => "" },
])("when CLAUDE_CONFIG_DIR $setting, a session ID is looked up there", async (example) => {
  const { directory, answering } = await server.createProject();
  const home = join(directory, example.name);
  mkdirSync(join(home, "projects/harbor"), { recursive: true });
  writeFileSync(join(home, `projects/harbor/${sessionId}.jsonl`), transcript);
  vi.stubEnv("HOME", directory);
  vi.stubEnv("CLAUDE_CONFIG_DIR", example.config(home));

  const output = await answering(() => "save", "import", "claude", sessionId);

  expect(output).toContain("Saved 4 Records");
});
