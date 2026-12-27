import { execFile } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { prepareScanner } from "@friction/ingestion/testing";
import { Effect, Schema } from "effect";
import { beforeAll, expect, test } from "vite-plus/test";
import { executeCli } from "../../entrypoints/cli.ts";
import { sessionId, transcript } from "../../testing/imports.ts";
import { completedCall } from "../../testing/sessions.ts";
import { openCli } from "../../testing/source-commands.ts";

type Cli = Awaited<ReturnType<typeof openCli>>;
let settings: Cli["settings"];
let request: Cli["request"];
let createDirectory: Cli["createDirectory"];
let createProject: Cli["createProject"];

beforeAll(async () => {
  await prepareScanner();
  const cli = await openCli();
  ({ settings, request, createDirectory, createProject } = cli);

  return () => cli[Symbol.asyncDispose]();
}, 90_000);

const fromScript = (directory: string, ...args: string[]) =>
  promisify(execFile)(
    process.execPath,
    [join(import.meta.dirname, "../../entrypoints/cli.ts"), "--dev", ...args],
    {
      cwd: directory,
      env: {
        ...process.env,
        FRICTION_DEV_PORT: String(settings.port),
        FRICTION_DEV_DATA_DIR: settings.dataRoot,
      },
      timeout: 8000,
    },
  );

test("listing Sources needs a linked Workspace and says how to get one", async () => {
  const { cli } = createDirectory();

  await expect(cli("sources", "list")).rejects.toContain("cli.ts' --dev init");
});

test("the list describes each Source without showing its conversation", async () => {
  const { cli, importSession, workspace } = await createProject();
  const id = await importSession(transcript("private conversation"));

  const listed = await cli("sources", "list");

  expect(listed).toContain(`Workspace ${workspace}`);
  expect(listed).toContain(id);
  expect(listed).toContain(sessionId);
  expect(listed).toContain("2 Records");
  expect(listed).not.toContain("private conversation");
});

// An Analysis takes a limited number of characters, so the list shows what each Source would use.
test("the list shows how many characters of Records each Source holds", async () => {
  const { cli, importSession } = await createProject();
  const id = await importSession(transcript("x".repeat(5000)));

  const listed = await cli("sources", "list");

  expect(listed).toMatch(new RegExp(`^Source ${id} · 2 Records · 5,\\d{3} characters$`, "m"));
});

test("--workspace lists another Workspace for that command only", async () => {
  const { cli, importSession } = await createProject();
  const other = await createProject();
  const id = await importSession(transcript("First"));

  const overridden = await cli("sources", "list", "--workspace", other.workspace);

  expect(overridden).toBe(`No Sources in Workspace ${other.workspace}.`);
  expect(await cli("sources", "list")).toContain(id);
});

function sessionWithTools() {
  const lines = transcript("Look up tickets").split("\n");
  lines.splice(
    2,
    0,
    completedCall({ server: "trains", tool: "find", start: 30, end: 90 }),
    completedCall({ server: "booking", tool: "find", start: 30, end: 90 }),
    completedCall({ server: "trains", tool: "find", start: 30, end: 90 }),
  );
  return lines.join("\n");
}

test("the list identifies a session by its times and MCP servers, without tool content", async () => {
  const { cli, importSession } = await createProject();
  await importSession(sessionWithTools());

  const listed = await cli("sources", "list");

  expect(listed).toContain("1970-01-01T00:00:00.030Z – 1970-01-01T00:00:00.090Z");
  expect(listed).toMatch(/MCP servers +booking, trains$/m);
  expect(listed).not.toMatch(/Look up|private/);
});

test("showing a Source prints every Record in order, with its citation", async () => {
  const { directory, importSession, workspace } = await createProject();
  const id = await importSession(transcript("One", "Two", "Three", "Four", "Five", "Last"));

  const { stdout: shown } = await fromScript(directory, "sources", "show", id);

  expect(shown).toContain(`Workspace ${workspace}`);
  expect(shown).toContain(sessionId);
  expect(shown).toContain("12 Records");
  expect(shown).toContain(`${id}.R1 · Turn 1 · Line 2`);
  expect(shown).toContain(`${id}.R12 · Turn 6 · Line 13`);
  expect(shown).toMatch(/User {2}One.*User {2}Last.*Agent \(final\) {2}Done/s);
}, 20_000);

test("showing a Source hides secrets and terminal control characters", async () => {
  const { directory, importSession } = await createProject();
  const id = await importSession(transcript("First\u001b[2J password=private-secret"));

  const { stdout: shown } = await fromScript(directory, "sources", "show", id);

  expect(shown).toContain("password=[REDACTED]");
  expect(shown).not.toContain("private-secret");
  expect(shown).not.toContain("\u001b");
}, 20_000);

test("a Source stays readable when its transcript is gone", async () => {
  const { cli, importSession, transcriptPath } = await createProject();
  const id = await importSession(transcript("First"));
  writeFileSync(transcriptPath, "unavailable");

  expect(await cli("sources", "show", id)).toContain("User  First");
});

test("a Source missing from the Workspace says where to look for it", async () => {
  const { cli, importSession } = await createProject();
  const { workspace: other } = await createProject();
  const id = await importSession(transcript("First"));

  const shown = cli("sources", "show", id, "--workspace", other);

  await expect(shown).rejects.toContain(`Source not found in Workspace ${other}.`);
  await expect(shown).rejects.toContain(`cli.ts' --dev sources list --workspace='${other}'`);
});

test("showing a citation prints only that Record", async () => {
  const { cli, importSession } = await createProject();
  const id = await importSession(sessionWithTools());

  const shown = await cli("sources", "show", `${id}.R5`);

  expect(shown).toContain(`${id}.R5`);
  expect(shown).toContain("Feedback for R2");
  expect(shown).toContain("private reply");
  expect(shown).not.toMatch(/Look up tickets|private args|\.R[46]/);
});

// analyze prints the Records a Claim cites as one line per Source: a whole ref, then positions.
test("positions after a citation show those Records of the same Source too", async () => {
  const { cli, importSession } = await createProject();
  const id = await importSession(sessionWithTools());

  const shown = await cli("sources", "show", `${id}.R5`, "R1", "R8", "R5");

  expect(shown.match(/^src_\S+\.R\d+/gm)).toEqual([`${id}.R5`, `${id}.R1`, `${id}.R8`]);
  expect(shown).toContain("User  Look up tickets");
  expect(shown).toContain("Feedback for R2");
});

test("a position past the end of the Source is named, and no Record is shown", async () => {
  const { cli, importSession } = await createProject();
  const id = await importSession(transcript("First"));

  const shown = cli("sources", "show", `${id}.R1`, "R3");

  await expect(shown).rejects.toMatch(/^Record R3 not found\./);
  await expect(shown).rejects.not.toContain("User  First");
});

test("cited Records share screens in a terminal, like the Records of a whole Source", async () => {
  const { answering, importSession } = await createProject();
  const long = "x".repeat(3000);
  const id = await importSession(transcript("One", long, long));
  const offered: string[] = [];

  const lastScreen = await answering(
    (prompt) => {
      offered.push(prompt);
      return "n";
    },
    "sources",
    "show",
    `${id}.R1`,
    "R3",
    "R5",
  );

  expect(offered).toHaveLength(1);
  expect(offered[0]).toMatch(/\.R1 .*\.R3 /s);
  expect(lastScreen).toContain(`${id}.R5`);
  expect(`${offered[0]}${lastScreen}`).not.toMatch(/\.R[246]/);
});

test("the last page is shown even when a single cited Record is left for it", async () => {
  const { answering, importSession, workspace } = await createProject();
  const id = await importSession(transcript("1", "2", "3", "4", "5", "6"));
  const others = Array.from({ length: 10 }, (_, index) => `R${index + 2}`);
  const offered: string[] = [];

  const lastScreen = await answering(
    (prompt) => {
      offered.push(prompt);
      return "n";
    },
    "sources",
    "show",
    `${id}.R1`,
    ...others,
  );

  expect(offered.at(-1)).toContain(`${id}.R10 `);
  expect(lastScreen).toContain(`${id}.R11 `);
  expect([...offered, lastScreen].join("\n").split(`Workspace ${workspace}`)).toHaveLength(2);
});

test("a large Record gets a page of its own, and the rest still follow", async () => {
  const { cli, importSession, workspace } = await createProject();
  const id = await importSession(transcript("x".repeat(70 * 1024), "Last"));

  const page = await request({
    action: "show",
    id,
    selection: { name: workspace },
    position: 1,
    through: 4,
  });
  const shown = await cli("sources", "show", id);

  expect(page).toHaveLength(1);
  expect(shown).toContain(`${id}.R2`);
  expect(shown).toMatch(/\.R3 .*User {2}Last/s);
  expect(shown).toContain(`${id}.R4`);
});

const sixTurns = ["First", "Two", "Three", "Four", "Five", "Last"];

test("pressing Enter closes a long Source", async () => {
  const { answering, importSession } = await createProject();
  const id = await importSession(transcript(...sixTurns));

  const closed = await answering(() => "", "sources", "show", id);

  expect(closed).toBe(`Closed Source ${id}.`);
});

test("a Source being read doesn't grow when Records are added", async () => {
  const { answering, cli, importSession } = await createProject();
  const id = await importSession(transcript(...sixTurns));
  let firstScreen = "";

  const lastScreen = await answering(
    async (prompt) => {
      firstScreen = prompt;
      await importSession(transcript(...sixTurns, "Added"));
      return "n";
    },
    "sources",
    "show",
    id,
  );

  expect(firstScreen).toContain(`${id}.R10`);
  expect(firstScreen).not.toContain("Last");
  expect(lastScreen).toContain("Last");
  expect(lastScreen).not.toContain("Added");
  expect(await cli("sources", "list")).toContain("14 Records");
});

test.for(["", "y"])(
  "removal explains what will be lost, and answering %j keeps the Source",
  async (answer) => {
    const { answering, cli, importSession, workspace } = await createProject();
    const id = await importSession(transcript("Review this"));
    let explanation = "";

    const cancelled = await answering(
      (prompt) => {
        explanation = prompt;
        return answer;
      },
      "sources",
      "remove",
      id,
    );

    expect(explanation).toContain(`Workspace ${workspace}`);
    expect(explanation).toContain("2 Records");
    expect(explanation).toContain("invalidates their citations");
    expect(explanation).not.toContain("Review this");
    expect(cancelled).toContain("Cancelled");
    expect(await cli("sources", "show", id)).toContain(`${id}.R1`);
  },
);

test("confirming removal deletes the Source and keeps the transcript", async () => {
  const { answering, cli, importSession, transcriptPath } = await createProject();
  const original = transcript("Review this");
  const id = await importSession(original);

  const removed = await answering(() => "remove", "sources", "remove", id);

  expect(removed).toContain(`Removed ${id}`);
  expect(await cli("sources", "list")).toContain("No Sources");
  await expect(cli("sources", "show", id)).rejects.toMatch(/not found/);
  expect(readFileSync(transcriptPath, "utf8")).toBe(original);
});

test("removing a missing Source fails before asking for confirmation", async () => {
  const { answering, importSession } = await createProject();
  const { workspace: other } = await createProject();
  const id = await importSession(transcript("First"));
  const prompts: string[] = [];

  const removal = answering(
    (prompt) => {
      prompts.push(prompt);
      return "remove";
    },
    "sources",
    "remove",
    id,
    "--workspace",
    other,
  );

  await expect(removal).rejects.toMatch(/not found/);
  expect(prompts).toEqual([]);
});

test("a script can't remove a Source", async () => {
  const { cli, directory, importSession } = await createProject();
  const id = await importSession(transcript("First"));

  await expect(fromScript(directory, "sources", "remove", id)).rejects.toThrow(
    /interactive terminal/,
  );

  expect(await cli("sources", "list")).toContain(id);
}, 20_000);

test("removal stops if Records were added while the developer was deciding", async () => {
  const { answering, cli, importSession } = await createProject();
  const id = await importSession(transcript("First"));

  const removal = answering(
    async () => {
      await importSession(transcript("First", "Added"));
      return "remove";
    },
    "sources",
    "remove",
    id,
  );

  await expect(removal).rejects.toMatch(/changed/);
  expect(await cli("sources", "show", id)).toContain("Added");
});

test("removal stops if the project was linked elsewhere while the developer was deciding", async () => {
  const { answering, cli, importSession, workspace } = await createProject();
  const { workspace: other } = await createProject();
  const id = await importSession(transcript("First"));

  const removal = answering(
    async () => {
      await cli("workspace", "link", other);
      return "remove";
    },
    "sources",
    "remove",
    id,
  );

  await expect(removal).rejects.toMatch(/not found/);
  expect(await cli("sources", "list", "--workspace", workspace)).toContain(id);
});

const operations = [
  { action: "list" },
  { action: "describe" },
  { action: "reviewRemoval" },
  { action: "show", position: 1, through: 2 },
  { action: "remove", recordCount: 2, investigations: [] },
];

test.for(operations)("an agent's MCP grant doesn't allow the $action operation", async (body) => {
  const { cli, importSession, workspace } = await createProject();
  const id = await importSession(transcript("First"));
  await cli("access", "grant", "codex");
  const headers = Schema.decodeUnknownSync(
    Schema.fromJsonString(Schema.Struct({ Authorization: Schema.String })),
  )(await cli("mcp", "headers"));

  const response = await fetch(`http://127.0.0.1:${settings.port}/api/sources`, {
    method: "POST",
    headers: { ...headers, "content-type": "application/json" },
    body: JSON.stringify({ ...body, id, selection: { name: workspace } }),
  });

  expect(response.status).toBe(401);
  expect(await cli("sources", "list")).toContain(id);
});

test.for([
  { action: "reviewRemoval" },
  { action: "show", position: 1, through: 2 },
  { action: "remove", recordCount: 2, investigations: [] },
] as const)("the $action operation can't reach a Source in another Workspace", async (body) => {
  const { cli, importSession, workspace } = await createProject();
  const { workspace: other } = await createProject();
  const id = await importSession(transcript("First"));

  const refusal = request({ ...body, id, selection: { name: other } });

  await expect(refusal).rejects.toMatch(/not found/);
  await expect(refusal).rejects.not.toContain(workspace);
  expect(await cli("sources", "list")).toContain(id);
});

const sourceId = `src_${sessionId}`;

test.for([
  "sources",
  "sources show",
  "sources show bad.R1",
  `sources show ${sourceId}.R0`,
  `sources show ${sourceId}.R01`,
  `sources show ${sourceId}.R9007199254740993`,
  `sources show ${sourceId}.R2suffix`,
  "sources show src_123",
  `sources show ${sourceId} R2`,
  `sources show ${sourceId}.R1 2`,
  `sources show ${sourceId}.R1 R0`,
  `sources show ${sourceId}.R1 ${sourceId}.R2`,
  `sources remove ${sourceId}.R1`,
  `sources remove ${sessionId}`,
  `sources remove codex-${sessionId}`,
  "sources remove --yes",
  "sources list extra",
  "sources list --workspace=A --workspace=B",
  "sources list --workspace=",
])("%s explains the usage without contacting the server", async (command) => {
  await expect(Effect.runPromise(executeCli("unused", command.split(" ")))).rejects.toContain(
    "Usage",
  );
});
