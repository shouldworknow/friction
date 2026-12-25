import { randomUUID } from "node:crypto";
import { mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { prepareScanner } from "@friction/ingestion/testing";
import { beforeAll, expect, test } from "vite-plus/test";
import { interruptFirstTurn, withToolCalls } from "../testing/import-reviews.ts";
import { sessionId, transcript } from "../testing/imports.ts";
import { connect, runtime } from "../testing/mcp.ts";
import { openWorkspace } from "../testing/reader.ts";
import { grant, multiServer, save } from "../testing/sessions.ts";

const anotherSession = (contents: string) => contents.replace(sessionId, randomUUID());
const nothing = { sources: [], total: 0, nextOffset: null };

let shared: Awaited<ReturnType<typeof openWorkspace>>;
let datedId: string;
let undatedId: string;

beforeAll(async () => {
  await prepareScanner();
  shared = await openWorkspace();
  datedId = await shared.importSession(multiServer());
  undatedId = await shared.importSession(anotherSession(transcript("private request")));

  return () => shared[Symbol.asyncDispose]();
}, 90_000);

const dated = () => ({
  id: datedId,
  type: "codex",
  startedAt: "1970-01-01T00:00:00.010Z",
  endedAt: "1970-01-01T00:00:00.080Z",
  servers: ["github", "harbor"],
  serverStats: [
    { server: "github", callCount: 1, failedCallCount: 0, toolCount: 1 },
    { server: "harbor", callCount: 3, failedCallCount: 1, toolCount: 2 },
  ],
  recordKinds: ["action", "agent", "feedback", "request"],
  turnCount: 1,
  recordCount: 10,
});

const undated = () => ({
  id: undatedId,
  type: "codex",
  startedAt: null,
  endedAt: null,
  servers: [],
  serverStats: [],
  recordKinds: ["agent", "request"],
  turnCount: 1,
  recordCount: 2,
});

test("the list describes each Source by its times, MCP servers and size", async () => {
  expect(await shared.listSources()).toEqual({
    sources: [dated(), undated()],
    total: 2,
    nextOffset: null,
  });
});

test("the list shows neither the conversation nor the session ID", async () => {
  const result = JSON.stringify(await shared.callTool("list_sources"));

  expect(result).toContain(datedId);
  expect(result).not.toContain("private");
  expect(result).not.toContain(sessionId);
});

test.for(["github", "harbor"])(
  "filtering by %s finds the Source that used it and still describes all its servers",
  async (server) => {
    expect(await shared.listSources({ server })).toEqual({
      sources: [dated()],
      total: 1,
      nextOffset: null,
    });
  },
);

test("a server filter needs the whole name", async () => {
  expect(await shared.listSources({ server: "har" })).toEqual(nothing);
});

test.for([
  { range: "starting at its last activity", filter: { from: "1970-01-01T00:00:00.080Z" } },
  { range: "ending at its first activity", filter: { to: "1970-01-01T00:00:00.010Z" } },
  {
    range: "within its activity",
    filter: { from: "1970-01-01T00:00:00.050Z", to: "1970-01-01T00:00:00.070Z" },
  },
  {
    range: "written in another time zone",
    filter: { from: "1970-01-01T01:00:00.080+01:00" },
  },
])("a time range $range finds the Source, but none without times", async ({ filter }) => {
  expect(await shared.listSources(filter)).toMatchObject({ total: 1, sources: [dated()] });
});

test.for([
  { range: "after its last activity", filter: { from: "1970-01-01T00:00:00.081Z" } },
  { range: "before its first activity", filter: { to: "1970-01-01T00:00:00.009Z" } },
])("a time range $range leaves the Source out", async ({ filter }) => {
  expect(await shared.listSources(filter)).toEqual(nothing);
});

test("a server's calls don't have to fall within the time range", async () => {
  const afterGithubCall = { from: "1970-01-01T00:00:00.050Z", to: "1970-01-01T00:00:00.070Z" };

  expect(await shared.listSources({ server: "github", ...afterGithubCall })).toMatchObject({
    total: 1,
    sources: [dated()],
  });
});

test.for([{ from: "2026-02-30T00:00:00Z" }, { to: "yesterday" }])(
  "%o is refused with the format to use",
  async (filter) => {
    expect(await shared.listRefusal(filter)).toContain("Use ISO timestamps");
  },
);

const reversed = { from: "2026-01-02T00:00:00Z", to: "2026-01-01T00:00:00Z" };

test("a time range that ends before it starts is refused", async () => {
  expect(await shared.listRefusal(reversed)).toContain(
    "The start time (from) must be at or before the end time (to).",
  );
});

test("an offset past the last Source returns an empty page with the full total", async () => {
  expect(await shared.listSources({ offset: 12 })).toEqual({ ...nothing, total: 2 });
});

test("refused requests don't count as using the grant", async () => {
  await using workspace = await openWorkspace();

  await workspace.listRefusal({ from: "yesterday" });
  await workspace.listRefusal(reversed);

  expect(await workspace.accessStatus()).toContain("Never");
}, 20_000);

test("Sources are paged by latest activity, then by ID, with undated ones last", async () => {
  await using workspace = await openWorkspace();
  const undatedIds: string[] = [];
  for (let count = 0; count < 19; count++)
    undatedIds.push(await workspace.importSession(anotherSession(transcript("Undated"))));
  const older = await workspace.importSession(multiServer(80));
  const newer = await workspace.importSession(anotherSession(multiServer(100)));
  const ordered = [newer, older, ...undatedIds.toSorted()].map((id) => ({ id }));

  expect(await workspace.listSources()).toMatchObject({
    sources: ordered.slice(0, 20),
    total: 21,
    nextOffset: 20,
  });
  expect(await workspace.listSources({ offset: 20 })).toMatchObject({
    sources: ordered.slice(20),
    total: 21,
    nextOffset: null,
  });
}, 20_000);

test("a connected agent sees Sources as they are saved, continued and removed", async () => {
  await using workspace = await openWorkspace();
  expect(await workspace.listSources()).toEqual(nothing);

  const id = await workspace.importSession(transcript("First"));
  expect(await workspace.listSources()).toMatchObject({
    total: 1,
    sources: [{ id, turnCount: 1 }],
  });

  await workspace.importSession(transcript("First", "Second"));
  expect(await workspace.listSources()).toMatchObject({
    total: 1,
    sources: [{ id, turnCount: 2, recordCount: 4 }],
  });

  await workspace.removeSource(id, 4);
  expect(await workspace.listSources()).toEqual(nothing);
}, 20_000);

test("an interrupted turn counts, but one still in progress doesn't", async () => {
  await using workspace = await openWorkspace();
  const events = interruptFirstTurn(transcript("Interrupted", "Finished", "In progress"));
  await workspace.importSession(events.split("\n").slice(0, -1).join("\n"));

  expect(await workspace.listSources()).toMatchObject({
    sources: [{ turnCount: 2, recordCount: 3, recordKinds: ["agent", "omission", "request"] }],
  });
}, 20_000);

test("a server name that contains private data is masked", async () => {
  await using workspace = await openWorkspace();
  const call = {
    server: "private@example.com",
    tool: "search",
    arguments: {},
    result: { content: [] },
  };
  await workspace.importSession(withToolCalls(transcript("First"), call));

  const result = await workspace.callTool("list_sources");

  expect(result.structuredContent).toMatchObject({
    sources: [{ servers: ["[REDACTED]"], serverStats: [{ server: "[REDACTED]", callCount: 1 }] }],
  });
  expect(JSON.stringify(result)).not.toContain("private@example.com");
}, 20_000);

type Server = Awaited<ReturnType<typeof runtime>>;

async function listAs(server: Server, name: string, filter = {}) {
  await using session = await connect(server.url, await server.headers("--workspace", name));
  await session.client.listTools();
  const result = await session.client.callTool({ name: "list_sources", arguments: filter });
  return result.structuredContent;
}

test("each Workspace's grant lists only that Workspace's Sources", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-isolation-"));
  await using server = await runtime(data.path);
  await grant(server, "Harbor");
  await grant(server, "Other");
  const path = join(data.path, "session.jsonl");
  const own = await save(server, path, transcript("First"), "Harbor");
  const copy = await save(server, path, multiServer(), "Other");

  expect(await listAs(server, "Harbor")).toMatchObject({
    total: 1,
    sources: [{ id: own, serverStats: [] }],
  });
  expect(await listAs(server, "Harbor", { server: "harbor" })).toEqual(nothing);
  expect(await listAs(server, "Other")).toMatchObject({
    total: 1,
    sources: [{ id: copy, recordCount: 10 }],
  });
}, 20_000);

test("the list is the same after a restart", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-restart-"));
  let beforeRestart: unknown;
  {
    await using server = await runtime(data.path);
    await grant(server);
    await save(server, join(data.path, "session.jsonl"), multiServer());
    beforeRestart = await listAs(server, "Harbor");
  }

  await using server = await runtime(data.path);

  expect(beforeRestart).toMatchObject({ total: 1 });
  expect(await listAs(server, "Harbor")).toEqual(beforeRestart);
}, 20_000);
