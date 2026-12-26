import { Effect } from "effect";
import { afterEach, expect, test, vi } from "vite-plus/test";
import { commandLine, executeCli } from "../../entrypoints/cli.ts";

afterEach(() => vi.unstubAllEnvs());

// A mistake in the command is reported before anything reaches the server.
const mistake = (command: string) =>
  Effect.runPromise(Effect.flip(executeCli("unused", command.split(" "))));

const run = (...args: string[]) => Effect.runPromise(commandLine(args));

test("a mistake is named above the usage of its command alone", async () => {
  expect(await mistake("sources list extra")).toBe(
    [
      'Unexpected argument "extra" for sources list.',
      "",
      "Usage",
      "  sources list [--workspace <name>]                                          List imported Sources",
      "  sources show <source-id|record-ref> [R<position>...] [--workspace <name>]  Inspect a Source or cited Records",
      "  sources remove <source-id> [--workspace <name>]                            Remove a Source and its Records",
    ].join("\n"),
  );
});

test.for([
  ["serve extra", 'Unexpected argument "extra" for serve.', "serve  "],
  ["init extra", 'Unexpected argument "extra" for init.', "workspace link"],
  ["workspace", "workspace needs a command: list, current, create or link.", "workspace link"],
  [
    "workspace init",
    'Unknown workspace command "init". Use list, current, create or link.',
    "init",
  ],
  ["workspace create", "workspace create needs a name.", "workspace create"],
  ["workspace link ", "workspace link needs a name.", "workspace link"],
  ["workspace list --workspace other", "workspace list doesn't accept --workspace.", "workspace"],
  ["init --workspace other", "init doesn't accept --workspace.", "workspace current"],
  ["import", "import needs codex or claude.", "import <codex|claude>"],
  [
    "import gemini session",
    'Unknown agent "gemini". Use codex or claude.',
    "import <codex|claude>",
  ],
  ["sources", "sources needs a command: list, show or remove.", "sources show"],
  ["sources show", "sources show needs a Source ID or Record ref.", "sources show"],
  [
    "records extra",
    'Unexpected argument "extra" for records. Quote a value that contains spaces.',
    "records [",
  ],
  ["records --failed=yes", "--failed takes no value.", "records ["],
  [
    "records --search two words",
    'Unexpected argument "words" for records. Quote a value that contains spaces.',
    "records [",
  ],
  [
    "analyze",
    "Choose the analyst that receives the Records: --codex or --claude.",
    "analyze <--codex|--claude>",
  ],
  [
    "analyze --codex --claude",
    "Choose one analyst: --codex or --claude.",
    "analyze <--codex|--claude>",
  ],
  ["setup", "setup needs codex or claude.", "setup <codex|claude>"],
  ["setup gemini", 'Unknown agent "gemini". Use codex or claude.', "setup <codex|claude>"],
  ["access", "access needs a command: grant, revoke, list or status.", "access grant"],
  ["access grant", "access grant needs a client name.", "access grant"],
  ["access list codex", 'Unexpected argument "codex" for access list.', "access list"],
  ["mcp", "mcp needs a command: headers.", "mcp headers"],
  ["mcp tools", 'Unknown mcp command "tools". Use headers.', "mcp headers"],
] as const)("'%s' says what to change", async ([command, complaint, usage]) => {
  const [first, ...shown] = (await mistake(command)).split("\n");

  expect(first).toBe(complaint);
  expect(shown.join("\n")).toContain(`  ${usage}`);
  // Each of these commands has at most five lines of usage.
  expect(shown.length).toBeLessThanOrEqual(7);
});

test("an argument split by a space is told apart from a missing quote", async () => {
  expect(await mistake("workspace link Team space")).toContain(
    'Unexpected argument "space" for workspace link. Quote a value that contains spaces.',
  );
});

test.for([
  ["sources list --json", "Unknown option --json."],
  ["sources list -j", "Unknown option -j."],
  ["sources list --workspace", "Missing value for --workspace."],
  ["sources list --workspace --json", "Missing value for --workspace."],
  ["sources list --workspace=", "Missing value for --workspace."],
  ["sources list --workspace=A --workspace=B", "Repeated option --workspace."],
  ["setup codex --install-skill=yes", "--install-skill takes no value."],
  ["sources list --dev", "Unknown option --dev. Put --dev before the command."],
] as const)("'%s' names the option at fault", async ([command, complaint]) => {
  expect(await mistake(command)).toContain(`${complaint}\n\nUsage\n`);
});

const sourceId = "src_019ae9bb-c725-73fc-9d79-eab51264b182";

test.for([
  ["sources show abc", 'Invalid Source ID or Record ref "abc".'],
  [`sources show ${sourceId}/R6`, "add .R<position> for one Record"],
  [`sources show ${sourceId}.R0`, "add .R<position> for one Record"],
  [
    `sources show ${sourceId} R2`,
    'Unexpected argument "R2" for sources show. Name the first Record whole, as <source-id>.R<position>.',
  ],
  [
    `sources show ${sourceId}.R1 ${sourceId}.R2`,
    `Invalid position "${sourceId}.R2". After a Record ref, add R<position> for another Record of the same Source.`,
  ],
  [`sources show ${sourceId}.R1 R0`, 'Invalid position "R0".'],
  [`sources remove ${sourceId}.R1`, `Invalid Source ID "${sourceId}.R1".`],
  ["sources remove abc", "Use an ID from sources list, such as src_<uuid>."],
  ["records --source abc", 'Invalid Source ID "abc".'],
  ["analyze --codex abc", 'Invalid Source ID "abc". Use an ID from sources list'],
  ["analyze --codex --question=", "Missing value for --question."],
  [
    "analyze --codex --question why did it fail",
    'Unexpected argument "did" for analyze. Quote a question that contains spaces.',
  ],
  [`analyze --codex --question ${"why".repeat(667)}`, "Ask in at most 2000 characters."],
  ["analyze --codex --question why\u0007", "Ask without control characters."],
  ["access grant !bad", 'Invalid client name "!bad".'],
  ["setup codex --client !bad", "letters, digits, dots, hyphens or underscores"],
  ["mcp headers --client !bad", 'Invalid client name "!bad".'],
] as const)("'%s' explains the value it can't use", async ([command, explanation]) => {
  expect(await mistake(command)).toContain(explanation);
});

test("a question of only spaces is missing", async () => {
  const asked = executeCli("unused", ["analyze", "--claude", "--question", "  "]);

  expect(await Effect.runPromise(Effect.flip(asked))).toContain("Missing value for --question.");
});

test("analyze names more Sources than it can take", async () => {
  const ids = Array.from(
    { length: 101 },
    (_, index) => `src_019ae9bb-c725-73fc-9d79-${String(index).padStart(12, "0")}`,
  );

  expect(await mistake(`analyze --codex ${ids.join(" ")}`)).toContain("Name at most 100 Sources.");
});

test("an unknown command is named above every command", async () => {
  const shown = await mistake("sorces list");

  expect(shown).toBe(`Unknown command "sorces".\n\n${await run("help")}`);
});

test("options without a command ask for one", async () => {
  expect(await mistake("--workspace Team")).toBe(`Missing command.\n\n${await run("help")}`);
});

test("what the developer typed can't move the cursor", async () => {
  expect(await mistake("sources list \u001b[2J")).toContain(
    String.raw`Unexpected argument "\u001b[2J" for sources list.`,
  );
});

test.for(["sources --help", "sources show -h", "help sources", "--dev sources --help"])(
  "'%s' shows the usage of sources alone, even with invalid settings",
  async (command) => {
    vi.stubEnv("FRICTION_PORT", "-1");
    vi.stubEnv("FRICTION_DEV_PORT", "-1");

    const shown = await run(...command.split(" "));

    expect(shown).toMatch(/^Usage\n {2}sources list /);
    expect(shown.split("\n")).toHaveLength(4);
  },
);

test.for(["-h", "help unknown"])("'%s' shows every command", async (command) => {
  expect(await run(...command.split(" "))).toBe(await run("help"));
});

test("help says how to see one command", async () => {
  expect(await run("help")).toContain("Add --help to a command to see only its usage.");
});
