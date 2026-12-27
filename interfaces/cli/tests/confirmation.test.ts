import { once } from "node:events";
import { createServer } from "node:http";
import { json } from "node:stream/consumers";
import { Effect, Result } from "effect";
import { expect, test } from "vite-plus/test";
import { execute, type CliSettings } from "../index.ts";

const workspace = "The developer's team";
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

async function openServer(replies: object[]) {
  const requests: unknown[] = [];
  const remaining = [...replies];
  const server = createServer((request, response) => {
    void json(request).then((body) => {
      requests.push(body);
      const reply = remaining.shift();
      if (reply && "failure" in reply) response.statusCode = 400;
      if (reply) response.end(JSON.stringify(reply));
      else response.destroy();
    });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Missing test port.");
  return {
    port: address.port,
    requests,
    [Symbol.asyncDispose]: () => server[Symbol.asyncDispose](),
  };
}

/** Runs a command against a server that gives these replies, then drops the connection. */
async function run(command: string[], replies: object[], ...answers: string[]) {
  await using server = await openServer(replies);
  const settings: CliSettings = {
    port: server.port,
    dev: true,
    dataRoot: "/demo",
    variables: { port: "FRICTION_DEV_PORT", dataRoot: "FRICTION_DEV_DATA_DIR" },
    cliPath: "/app/cli.ts",
    devPath: "/app/dev.ts",
    skillBundle: "/app/skill",
    authorization: Effect.succeed("synthetic"),
    openInBrowser: () => Effect.void,
    start: () => Effect.die("unexpected server startup"),
  };
  const prompts: string[] = [];
  const remaining = [...answers];
  const result = await Effect.runPromise(
    execute(settings, "/project", [...command, "--workspace", workspace], (prompt) => {
      prompts.push(prompt);
      return Effect.succeed(remaining.shift() ?? "");
    }).pipe(Effect.result),
  );
  return {
    prompts,
    requests: server.requests,
    output: () => Result.getOrThrow(result),
    error: () => Result.getOrThrow(Result.flip(result)),
  };
}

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
