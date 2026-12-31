import { expect, test } from "vite-plus/test";
import { run, workspace } from "./replying-server.ts";

const sessionId = "019ae9bb-c725-73fc-9d79-eab51264b182";
const id = `src_${sessionId}`;
const servers = ["x".repeat(4096)];
const preview = {
  workspace,
  type: "codex",
  sessionId,
  servers,
  clients: ["reviewer"],
  completedTurns: 1,
  omittedTurns: [],
  pendingTurns: [],
  outcome: "created",
  sourceId: null,
  disclosureRefs: [],
  added: 2,
  previewId: sessionId,
};
const details = {
  workspace,
  source: {
    id,
    externalId: sessionId,
    type: "codex",
    startedAt: null,
    endedAt: null,
    servers,
    recordCount: 2,
    characters: 480,
  },
};

const removal = { ...details, investigations: [], isUnderWay: false };

const footer = (prompt = "") => prompt.slice(-300);

const importSession = ["import", "codex", sessionId];
const removeSource = ["sources", "remove", id];

test("the prompt to save ends with the Workspace and who can read it", async () => {
  const { prompts } = await run(importSession, [preview], "save");

  expect(footer(prompts[0])).toContain(workspace);
  expect(footer(prompts[0])).toContain("reviewer");
});

test("the prompt to remove ends with the Source and its Workspace", async () => {
  const { prompts } = await run(removeSource, [removal], "remove");

  expect(footer(prompts[0])).toContain(id);
  expect(footer(prompts[0])).toContain(workspace);
});

test.for([
  { change: "saving", command: importSession, reply: preview, answer: "save" },
  { change: "removing", command: removeSource, reply: removal, answer: "remove" },
])(
  "if the reply to $change is lost, the error says how to check the Workspace",
  async ({ command, reply, answer }) => {
    const { error } = await run(command, [reply], answer);

    expect(error()).toMatch(/may have.*--dev sources list --workspace=.*team/s);
  },
);

async function disclosureWarning(ref: string) {
  const summary = { ...preview, outcome: "appended", sourceId: id, disclosureRefs: [ref] };
  const { prompts } = await run(importSession, [summary]);
  return prompts[0];
}

test("a removal says when Friction couldn't check what still cites the Source", async () => {
  const removed = { removed: id, deleted: 0, remaining: null };
  const { output } = await run(removeSource, [removal, removed], "remove");

  expect(output()).toMatch(
    /^Removed src_.*\nFriction couldn't check whether Findings still cite it\./,
  );
  expect(output()).toMatch(/ investigations list --workspace='The developer'\\''s team'$/);
});

test("a disclosure warning gives the command that shows the cited Record", async () => {
  const warning = await disclosureWarning(`${id}.R37`);

  expect(warning).toContain("Inspect");
  expect(warning).toContain(
    `--dev sources show '${id}.R37' --workspace='The developer'\\''s team'`,
  );
});

test("a disclosure warning says that importing again may not help", async () => {
  const warning = await disclosureWarning(`${id}.R37`);

  expect(warning).toMatch(/reimport.*same/i);
  expect(warning).not.toContain("Consider removing");
});

test("a cited Record says once why each kind of text was masked", async () => {
  const ref = `${id}.R2`;
  const inContext = { category: "credential", reason: "Credential in context" };
  const incomplete = { category: "omission", reason: "Incomplete inspection" };
  const record = {
    kind: "agent",
    phase: "final",
    text: "[REDACTED] [REDACTED] [OMITTED]",
    turn: 1,
    line: 3,
    redactions: [inContext, inContext, incomplete],
  };
  const page = [{ record, ref, importerVersion: "2", redactionVersion: "15" }];

  const { output } = await run(["sources", "show", ref], [details, page]);

  const notes = output()
    .split("\n")
    .filter((line) => line.includes("Redaction ("));
  expect(notes).toEqual([
    "  Redaction (credential)  Credential in context",
    "  Redaction (omission)  Incomplete inspection",
  ]);
});

test.for([
  { failure: "AnotherUnderWay", says: "Wait for it, or stop it in the browser." },
  { failure: "InvestigationCancelled", says: "was stopped in the browser. Nothing it found was" },
])("analyze explains $failure", async ({ failure, says }) => {
  const { error } = await run(["analyze", "--codex"], [{ failure: { _tag: failure } }]);

  expect(error()).toContain(says);
});

test("a citation past the last Record says how many Records there are", async () => {
  const { error } = await run(["sources", "show", `${id}.R3`], [details]);

  expect(error()).toContain("2 Records");
});

/** Adds ten Records from R37 on. The first is too long for one screen and the rest share another. */
async function reviewLongRecord() {
  const messages = ["x".repeat(9000), ...Array.from({ length: 9 }, () => "Later")];
  const records = messages.map((text, index) => ({
    kind: "request",
    turn: index + 1,
    line: index + 1,
    text,
  }));
  const { prompts, output } = await run(
    importSession,
    [
      { ...preview, outcome: "appended", sourceId: id, added: 10 },
      { position: 37, records },
      { active: true },
      { active: true },
      { sourceId: id, added: 10 },
    ],
    "r",
    "n",
    "n",
    "save",
  );
  const [, start, middle, end] = prompts;
  return { start, middle, end, output };
}

test("the review counts the Records being added", async () => {
  const { start, middle, end } = await reviewLongRecord();

  expect(start).toContain("Addition 1 of 10");
  expect(middle).toContain("9 more Records");
  expect(end).not.toContain("more Records");
});

test("a long Record is marked as continued and doesn't share its screens", async () => {
  const { middle, end } = await reviewLongRecord();

  expect(middle).toContain("R37 continued");
  expect(middle).not.toContain("Later");
  expect(end).toContain("Later");
  expect(end).toContain("R46");
});

test("every screen of the review ends with where all the Records would go", async () => {
  const { start, middle, end } = await reviewLongRecord();

  for (const screen of [start, middle, end]) {
    expect(footer(screen)).toContain(id);
    expect(footer(screen)).toContain(workspace);
    expect(footer(screen)).toContain("reviewer");
    expect(footer(screen)).toContain("save to add all 10 Records");
  }
});

test("saving from the end of the review reports how many Records were saved", async () => {
  const { output } = await reviewLongRecord();

  expect(output()).toContain("Saved 10");
});

test.for([
  { command: importSession, replies: [{}] },
  { command: ["sources", "list"], replies: [{}] },
  { command: ["sources", "show", id], replies: [{}] },
  { command: ["sources", "show", id], replies: [details, {}] },
])("an unreadable reply to $command points to the server's version", async (example) => {
  const { error } = await run(example.command, example.replies);

  expect(error()).toMatch(/different versions.*Restart the server/s);
});

const citing = (...held: { findings: number; titles: string[] }[]) =>
  held.map(({ findings, titles }, index) => ({
    id: `inv_${String(index).padStart(8, "0")}-0000-4000-8000-000000000000`,
    findings,
    citing: titles,
  }));

test.for([
  [1, "with 1 Finding.\n"],
  [2, "with 2 Findings, 1 of which doesn't cite it.\n"],
  [3, "with 3 Findings, 2 of which don't cite it.\n"],
] as const)(
  "before deleting %i Findings, a removal says how many don't cite the Source",
  async ([findings, says]) => {
    const investigations = citing({ findings, titles: ["Agents ask twice"] });
    const { prompts } = await run(removeSource, [{ ...removal, investigations }]);

    expect(prompts[0]).toContain(`remove all to also delete 1 Investigation ${says}`);
  },
);

const arrived = (count: number) =>
  citing(...Array.from({ length: count }, () => ({ findings: 1, titles: ["Agents guess"] })));

test("a removal names the Investigations that came to cite the Source meanwhile", async () => {
  const removed = { removed: id, deleted: 0, remaining: arrived(1) };
  const { output } = await run(removeSource, [removal, removed], "remove");

  expect(output()).toContain("1 Investigation with Findings about it wasn't deleted.");
  expect(output()).toContain(`investigations delete ${arrived(1)[0]?.id} `);
});

test("a removal names ten of the Investigations left and counts the rest", async () => {
  const removed = { removed: id, deleted: 0, remaining: arrived(12) };
  const { output } = await run(removeSource, [removal, removed], "remove");

  expect(output()).toContain("12 Investigations with Findings about it weren't deleted.");
  expect(output().match(/investigations delete inv_/g)).toHaveLength(10);
  expect(output()).toMatch(/ {2}and 2 more$/);
});
