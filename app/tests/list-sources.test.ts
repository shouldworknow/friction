import { randomUUID } from "node:crypto";
import { mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect } from "effect";
import { beforeAll, expect, test } from "vite-plus/test";
import { connect, runtime } from "../testing/mcp.ts";
import { sessionId, transcript } from "../testing/imports.ts";
import { requestSources } from "@friction/cli/testing";
import { completedCall, save, grant, multiServer } from "../testing/sessions.ts";
import { prepareScanner } from "@friction/ingestion/testing";

beforeAll(prepareScanner, 90_000);

test("list_sources sees committed imports and appends on an open session without exposing conversation content", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-discover-"));
  await using server = await runtime(data.path);
  await using session = await connect(server.url, await grant(server));
  const list = () => session.client.callTool({ name: "list_sources", arguments: {} });
  expect((await list()).structuredContent).toEqual({ sources: [], total: 0, nextOffset: null });
  const path = join(data.path, "selected.jsonl");
  const id = await save(server, path, transcript("private-request"));
  const result = await list();
  expect(result.structuredContent).toEqual({
    sources: [
      {
        id,
        type: "codex",
        startedAt: null,
        endedAt: null,
        servers: [],
        serverStats: [],
        recordKinds: ["agent", "request"],
        turnCount: 1,
        recordCount: 2,
      },
    ],
    total: 1,
    nextOffset: null,
  });
  expect(JSON.stringify(result)).not.toContain("private-request");
  expect(JSON.stringify(result)).not.toContain(sessionId);
  await save(server, path, transcript("private-request", "second"));
  expect((await list()).structuredContent).toMatchObject({
    sources: [{ id, turnCount: 2, recordCount: 4 }],
    total: 1,
  });
}, 20_000);

test("a server filter selects whole Sources and attributes overlapping results to their Actions", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-stats-"));
  await using server = await runtime(data.path);
  await using session = await connect(server.url, await grant(server));
  const path = join(data.path, "selected.jsonl");
  const id = await save(server, path, multiServer());
  const list = (name: string) =>
    session.client.callTool({ name: "list_sources", arguments: { server: name } });
  const result = await list("harbor");
  expect(result.structuredContent).toEqual({
    sources: [
      {
        id,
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
      },
    ],
    total: 1,
    nextOffset: null,
  });
  expect(JSON.stringify(result)).not.toContain("private");
  expect((await list("github")).structuredContent).toEqual(result.structuredContent);
  expect((await list("har")).structuredContent).toEqual({
    sources: [],
    total: 0,
    nextOffset: null,
  });
}, 20_000);

test("time bounds match overlapping Sources inclusively, skipping undated Sources", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-time-"));
  await using server = await runtime(data.path);
  await using session = await connect(server.url, await grant(server));
  const path = join(data.path, "selected.jsonl");
  const id = await save(server, path, multiServer());
  await save(server, path, transcript("undated").replace(sessionId, randomUUID()));
  const list = async (args: object) =>
    (await session.client.callTool({ name: "list_sources", arguments: { ...args } }))
      .structuredContent;
  expect(await list({ from: "1970-01-01T01:00:00.080+01:00" })).toMatchObject({
    total: 1,
    sources: [{ id }],
  });
  expect(await list({ to: "1970-01-01T00:00:00.010Z" })).toMatchObject({
    total: 1,
    sources: [{ id }],
  });
  expect(
    await list({
      server: "github",
      from: "1970-01-01T00:00:00.050Z",
      to: "1970-01-01T00:00:00.070Z",
    }),
  ).toMatchObject({ total: 1, sources: [{ id, recordCount: 10 }] });
  expect(await list({ from: "1970-01-01T00:00:00.081Z" })).toMatchObject({ total: 0 });
  expect(await list({ to: "1970-01-01T00:00:00.009Z" })).toMatchObject({ total: 0 });
}, 20_000);

test("invalid or reversed time bounds explain how to recover and leave access unused", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-invalid-"));
  await using server = await runtime(data.path);
  await using session = await connect(server.url, await grant(server));
  const list = (args: Record<string, string>) =>
    session.client.callTool({ name: "list_sources", arguments: args });
  const invalid = await list({ from: "2026-02-30T00:00:00Z" });
  expect(invalid.isError).toBe(true);
  expect(JSON.stringify(invalid.content)).toContain("ISO");
  expect((await list({ to: "yesterday" })).isError).toBe(true);
  expect((await list({ to: "9999-12-31T23:59:59-05:00" })).isError).toBe(true);
  expect((await list({ from: "0000-01-01T00:00:00+05:00" })).isError).toBe(true);
  const reversed = await list({ from: "2026-01-02T00:00:00Z", to: "2026-01-01T00:00:00Z" });
  expect(reversed.isError).toBe(true);
  expect(JSON.stringify(reversed.content)).toContain("from");
  expect(await server.run("access", "status", "codex", "--workspace", "Harbor")).toContain("Never");
}, 20_000);

test("live pages order Sources by latest activity, breaking ties by ID and keeping the full total", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-pages-"));
  await using server = await runtime(data.path);
  await using session = await connect(server.url, await grant(server));
  const path = join(data.path, "selected.jsonl");
  const ids: string[] = [];
  for (let index = 0; index < 19; index++) {
    ids.push(await save(server, path, transcript("undated").replace(sessionId, randomUUID())));
  }
  const dated = await save(server, path, multiServer());
  const newer = await save(server, path, multiServer(100).replace(sessionId, randomUUID()));
  const ordered = [newer, dated, ...ids.toSorted()].map((id) => ({ id }));
  const list = async (offset: number) =>
    (await session.client.callTool({ name: "list_sources", arguments: { offset } }))
      .structuredContent;
  expect(await list(0)).toMatchObject({ total: 21, nextOffset: 20, sources: ordered.slice(0, 20) });
  expect(await list(20)).toMatchObject({ total: 21, nextOffset: null, sources: ordered.slice(20) });
  expect(await list(30)).toEqual({ total: 21, nextOffset: null, sources: [] });
}, 20_000);

test("each grant sees only its Workspace's copy of the session, including after removal", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-isolation-"));
  await using server = await runtime(data.path);
  await using first = await connect(server.url, await grant(server));
  await using second = await connect(server.url, await grant(server, "Second"));
  const path = join(data.path, "selected.jsonl");
  const id = await save(server, path, transcript("private"));
  const other = await save(server, path, multiServer(), "Second");
  const call = { name: "list_sources", arguments: {} };
  expect((await first.client.callTool(call)).structuredContent).toMatchObject({
    total: 1,
    sources: [{ id, serverStats: [] }],
  });
  expect(
    (await first.client.callTool({ ...call, arguments: { server: "harbor" } })).structuredContent,
  ).toMatchObject({ total: 0 });
  await Effect.runPromise(
    requestSources(server.settings, {
      action: "remove",
      selection: { name: "Harbor" },
      id,
      recordCount: 2,
    }),
  );
  expect((await first.client.callTool(call)).structuredContent).toEqual({
    sources: [],
    total: 0,
    nextOffset: null,
  });
  expect((await second.client.callTool(call)).structuredContent).toMatchObject({
    total: 1,
    sources: [{ id: other, recordCount: 10 }],
  });
}, 20_000);

test("after restart, discovery reports saved turns including gaps and only redacted server names", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-reopen-"));
  let id: string;
  {
    await using server = await runtime(data.path);
    await grant(server);
    const lines = transcript("first", "interrupted", "last", "pending").split("\n");
    lines.pop();
    lines[4] = JSON.stringify({
      type: "event_msg",
      payload: { turn_id: "turn-1", type: "turn_aborted" },
    });
    lines.splice(
      2,
      0,
      completedCall({ server: "private@example.com", tool: "search", start: 10, end: 20 }),
    );
    id = await save(server, join(data.path, "selected.jsonl"), lines.join("\n"));
  }
  await using server = await runtime(data.path);
  await using session = await connect(server.url, await server.headers("--workspace", "Harbor"));
  await session.client.listTools();
  const result = await session.client.callTool({ name: "list_sources", arguments: {} });
  expect(result.structuredContent).toMatchObject({
    total: 1,
    sources: [
      {
        id,
        turnCount: 3,
        recordCount: 7,
        recordKinds: ["action", "agent", "feedback", "omission", "request"],
        servers: ["[REDACTED]"],
        serverStats: [{ server: "[REDACTED]", callCount: 1 }],
      },
    ],
  });
  expect(JSON.stringify(result)).not.toContain("private@example.com");
}, 20_000);
