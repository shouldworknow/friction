import { Effect, Schema } from "effect";
import { requestImport, requestSources, Saved, Summary } from "@friction/cli/testing";
import { randomUUID } from "node:crypto";
import { mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, expect, test } from "vite-plus/test";
import { connect, runtime } from "../testing/mcp.ts";
import { completedCall, save, grant, multiServer } from "../testing/sessions.ts";
import { sessionId, transcript } from "../testing/imports.ts";
import { prepareScanner } from "@friction/ingestion/testing";

beforeAll(prepareScanner, 90_000);

test("read_records opens a discovered Source and sees the next committed turn on the same connection", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-read-"));
  await using server = await runtime(data.path);
  await using session = await connect(server.url, await grant(server));
  await session.client.listTools();
  const path = join(data.path, "selected.jsonl");
  const id = await save(server, path, transcript("First request"));
  expect(
    (await session.client.callTool({ name: "list_sources", arguments: {} })).structuredContent,
  ).toMatchObject({ sources: [{ id }] });
  const read = async () =>
    (await session.client.callTool({ name: "read_records", arguments: { sourceIds: [id] } }))
      .structuredContent;
  expect(await read()).toMatchObject({
    total: 2,
    matchCount: 2,
    nextOffset: null,
    records: [
      {
        sourceId: id,
        ref: id + ".R1",
        turn: 1,
        position: 1,
        kind: "request",
        content: "First request",
        matched: true,
      },
      {
        sourceId: id,
        ref: id + ".R2",
        turn: 1,
        position: 2,
        kind: "agent",
        phase: "final",
        content: "Done",
        matched: true,
      },
    ],
  });
  await save(server, path, transcript("First request", "Follow up"));
  expect(await read()).toMatchObject({
    total: 4,
    records: [
      { ref: id + ".R1" },
      { ref: id + ".R2" },
      { ref: id + ".R3", turn: 2, content: "Follow up" },
      { ref: id + ".R4" },
    ],
  });
}, 20_000);

test("ordinary reads combine filters on both halves of overlapping interactions and honor Source order", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-filter-"));
  await using server = await runtime(data.path);
  await using session = await connect(server.url, await grant(server));
  const path = join(data.path, "selected.jsonl");
  const first = await save(
    server,
    path,
    transcript("First", "Second").replace(sessionId, randomUUID()),
  );
  const other = await save(server, path, multiServer());
  const read = async (args: Record<string, unknown>) =>
    (await session.client.callTool({ name: "read_records", arguments: args })).structuredContent;
  expect(await read({ kinds: ["request"] })).toMatchObject({
    total: 3,
    records: [{ sourceId: other }, { sourceId: first, turn: 1 }, { sourceId: first, turn: 2 }],
  });
  expect(
    await read({ sourceIds: [first, other, first], turns: { from: 1, to: 1 }, kinds: ["agent"] }),
  ).toMatchObject({ total: 2, records: [{ sourceId: first }, { sourceId: other }] });
  const pair = { server: "harbor", tool: "private_plan", status: "failed" };
  expect(
    await read({ server: "harbor", tool: "private_plan", positions: { from: 2, to: 5 } }),
  ).toMatchObject({
    matchCount: 2,
    total: 2,
    records: [
      { ...pair, position: 2, kind: "action", counterpartRef: other + ".R5" },
      { ...pair, position: 5, kind: "feedback", counterpartRef: other + ".R2" },
    ],
  });
  expect(await read({ kinds: ["feedback"], server: "github" })).toMatchObject({
    records: [{ position: 4, status: "completed", counterpartRef: other + ".R3" }],
  });
  expect(await read({ tool: "private_lookup", server: "github" })).toMatchObject({
    matchCount: 0,
    total: 0,
    records: [],
  });
}, 20_000);

test("status finds both halves of failed calls and expands context after matching", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-status-"));
  await using server = await runtime(data.path);
  await using session = await connect(server.url, await grant(server));
  const id = await save(server, join(data.path, "calls.jsonl"), multiServer());
  const read = async (args: Record<string, unknown>) =>
    (await session.client.callTool({ name: "read_records", arguments: args })).structuredContent;
  expect(await read({ status: "failed" })).toMatchObject({
    matchCount: 2,
    records: [
      { position: 2, kind: "action" },
      { position: 5, kind: "feedback" },
    ],
  });
  expect(
    await read({
      sourceIds: [id],
      server: "harbor",
      status: "failed",
      kinds: ["feedback"],
      context: "interaction",
    }),
  ).toMatchObject({
    matchCount: 1,
    records: [
      { position: 2, matched: false },
      { position: 5, matched: true },
    ],
  });
  expect(await read({ status: "completed", tool: "private_plan" })).toMatchObject({
    matchCount: 2,
    records: [{ position: 6 }, { position: 7 }],
  });
}, 20_000);

test("context expands after filtering, keeping direct matches and exact citation groups in caller order", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-context-"));
  await using server = await runtime(data.path);
  await using session = await connect(server.url, await grant(server));
  const id = await save(server, join(data.path, "session.jsonl"), multiServer());
  const read = async (args: Record<string, unknown>) =>
    (await session.client.callTool({ name: "read_records", arguments: args })).structuredContent;
  const ref = (position: number) => id + ".R" + position;
  const missing = ref(42);
  expect(
    await read({ kinds: ["feedback"], tool: "private_plan", context: "interaction" }),
  ).toMatchObject({
    matchCount: 2,
    total: 4,
    records: [
      { position: 2, matched: false },
      { position: 5, matched: true },
      { position: 6, matched: false },
      { position: 7, matched: true },
    ],
  });
  expect(
    await read({ refs: [ref(7), missing, ref(5), ref(6), ref(7)], context: "interaction" }),
  ).toMatchObject({
    matchCount: 3,
    total: 5,
    records: [
      { position: 6, matched: true },
      { position: 7, matched: true },
      { ref: missing, unavailable: true },
      { position: 2, matched: false },
      { position: 5, matched: true },
    ],
  });
  expect(await read({ refs: [ref(5), missing, ref(2)], context: "turn", offset: 8 })).toMatchObject(
    {
      matchCount: 2,
      total: 11,
      nextOffset: null,
      records: [
        { position: 9, matched: false },
        { position: 10, matched: false },
        { ref: missing, unavailable: true },
      ],
    },
  );
  expect(await read({ refs: [ref(7), ref(2), ref(7)] })).toMatchObject({
    matchCount: 2,
    total: 2,
    records: [
      { position: 7, server: "harbor", tool: "private_plan", counterpartRef: ref(6) },
      { position: 2, status: "failed", counterpartRef: ref(5) },
    ],
  });
  expect(await read({ server: "github", kinds: ["feedback"], context: "turn" })).toMatchObject({
    matchCount: 1,
    total: 10,
  });
}, 20_000);

test("malformed and mixed selectors leave last use unchanged, while unavailable citations are successful reads", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-invalid-"));
  await using server = await runtime(data.path);
  await using session = await connect(server.url, await grant(server));
  const id = await save(server, join(data.path, "selected.jsonl"), transcript("private task"));
  const status = () => server.run("access", "status", "codex", "--workspace", "Harbor");
  const read = (args: Record<string, unknown>) =>
    session.client.callTool({ name: "read_records", arguments: args });
  const refs = [id + ".R1"];
  for (const args of [
    { refs, sourceIds: [id] },
    { refs, tool: "test" },
    { refs, status: "failed" },
    { refs, search: "private" },
    { refs, kinds: ["request"] },
    { refs: [id + ".R0"] },
    { refs: ["missing"] },
    { turns: { from: 3, to: 1 } },
    { positions: { from: 2, to: 1 } },
    { sourceIds: [id, "src_" + randomUUID()] },
    { contentOffset: 1 },
    { refs, view: "overview", contentOffset: 1 },
    { refs, contentOffset: 100 },
    { refs, contentOffset: 100, offset: 1 },
  ]) {
    const result = await read(args);
    expect(result.isError).toBe(true);
    expect(JSON.stringify(result)).not.toContain("private task");
  }
  expect(await status()).toContain("Never");
  const ref = id + ".R9";
  expect((await read({ refs: [ref] })).structuredContent).toEqual({
    matchCount: 0,
    total: 1,
    nextOffset: null,
    records: [{ ref, unavailable: true }],
  });
  expect(await status()).toMatch(/Last successful tool call \d{4}-/);
}, 20_000);

test("search reaches literal payload keys beyond an overview and jumps into exact retained JSON", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-hits-"));
  await using server = await runtime(data.path);
  await using session = await connect(server.url, await grant(server));
  const json = multiServer().replace(
    '{"query":"private args"}',
    '{"preamble":"' + "a ".repeat(5100) + '","Late.Key+":[9007199254740992,9007199254740993]}',
  );
  const id = await save(server, join(data.path, "selected.jsonl"), json);
  const read = async (args: Record<string, unknown>) =>
    (await session.client.callTool({ name: "read_records", arguments: args })).structuredContent;
  const result = await read({ search: "late.key+", context: "interaction" });
  const ref = id + ".R3";
  expect(result).toMatchObject({
    total: 2,
    matchCount: 1,
    records: [
      {
        ref,
        matched: true,
        shortened: true,
        hits: [{ field: "content", excerpt: "Late.Key+" }],
        moreHits: false,
      },
      { position: 4, matched: false },
    ],
  });
  const {
    records: [first],
  } = Schema.decodeUnknownSync(
    Schema.Struct({
      records: Schema.NonEmptyArray(
        Schema.Struct({
          hits: Schema.optionalKey(
            Schema.NonEmptyArray(Schema.Struct({ contentOffset: Schema.Int })),
          ),
        }),
      ),
    }),
  )(result);
  const contentOffset = first.hits?.[0].contentOffset;
  expect(contentOffset).toBeGreaterThan(10000);
  expect(await read({ refs: [ref], contentOffset })).toMatchObject({
    records: [{ contentOffset, content: 'Late.Key+":[9007199254740992,9007199254740993]}' }],
  });
  expect(await read({ search: "9007199254740993" })).toMatchObject({
    matchCount: 1,
    records: [{ ref }],
  });
  expect(await read({ search: "GitHub" })).toMatchObject({
    matchCount: 2,
    records: [{ hits: [{ field: "server" }] }, { hits: [{ field: "server" }] }],
  });
  expect(await read({ search: "PRIVATE_ISSUE", kinds: ["feedback"] })).toMatchObject({
    matchCount: 1,
    records: [{ hits: [{ field: "tool" }] }],
  });
  expect(await read({ search: ref })).toMatchObject({ total: 0 });
  expect(await read({ search: "lateXkey+" })).toMatchObject({ total: 0 });
}, 20_000);

test("mixed exact references keep expanded turns in caller order across page and content boundaries", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-pages-"));
  await using server = await runtime(data.path);
  await using session = await connect(server.url, await grant(server));
  const body = "a ".repeat(4400) + "🧭";
  const lines = transcript(body, body).split("\n");
  for (const turn of [1, 0]) {
    const calls = multiServer()
      .split("\n")
      .slice(2, 4)
      .map((line) => line.replace("turn-0", "turn-" + turn));
    lines.splice(2 + turn * 2, 0, ...calls);
  }
  const id = await save(server, join(data.path, "two.jsonl"), lines.join("\n"));
  const ref = (n: number) => id + ".R" + n;
  const read = async (args: Record<string, unknown>) =>
    (await session.client.callTool({ name: "read_records", arguments: args })).structuredContent;
  const args = { refs: [ref(9), ref(42), ref(3), ref(11)], context: "turn" };
  const page = Schema.decodeUnknownSync(
    Schema.Struct({
      total: Schema.Int,
      matchCount: Schema.Int,
      nextOffset: Schema.NullOr(Schema.Int),
      records: Schema.Array(
        Schema.Struct({
          ref: Schema.String,
          matched: Schema.optionalKey(Schema.Boolean),
          unavailable: Schema.optionalKey(Schema.Boolean),
        }),
      ),
    }),
  );
  const first = page(await read(args));
  expect(first).toMatchObject({ total: 13, matchCount: 3, nextOffset: 7 });
  const second = page(await read({ ...args, offset: first.nextOffset }));
  expect(second).toMatchObject({ total: 13, matchCount: 3, nextOffset: null });
  const all = [...first.records, ...second.records];
  expect(all.map((item) => item.ref)).toEqual([7, 8, 9, 10, 11, 12, 42, 1, 2, 3, 4, 5, 6].map(ref));
  expect(all.filter((item) => item.matched).map((item) => item.ref)).toEqual([9, 11, 3].map(ref));
  expect(all[6]).toEqual({ ref: ref(42), unavailable: true });
  expect(await read({ ...args, offset: 99 })).toEqual({
    total: 13,
    matchCount: 3,
    nextOffset: null,
    records: [],
  });
  const refs = [ref(7)];
  expect(await read({ refs, view: "overview" })).toMatchObject({ records: [{ shortened: true }] });
  const chunk = Schema.decodeUnknownSync(
    Schema.Struct({
      records: Schema.NonEmptyArray(
        Schema.Struct({ content: Schema.String, nextContentOffset: Schema.Int }),
      ),
    }),
  )(await read({ refs })).records[0];
  expect(await read({ refs, contentOffset: chunk.nextContentOffset })).toMatchObject({
    records: [{ content: body.slice(chunk.content.length), contentOffset: chunk.content.length }],
  });
}, 20_000);

test("removed, foreign and missing citations are indistinguishable and revocation blocks the open session", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-private-"));
  await using server = await runtime(data.path);
  await using session = await connect(server.url, await grant(server));
  await grant(server, "Other");
  const path = join(data.path, "selected.jsonl");
  const id = await save(server, path, transcript("private task"));
  const other = await save(server, path, transcript("other secret"), "Other");
  const read = (args: Record<string, unknown>) =>
    session.client.callTool({ name: "read_records", arguments: args });
  const refs = [other + ".R1", id + ".R1", "src_" + randomUUID() + ".R1"];
  expect((await read({ refs })).structuredContent).toMatchObject({
    matchCount: 1,
    total: 3,
    records: [{ unavailable: true }, { content: "private task" }, { unavailable: true }],
  });
  expect((await read({ search: "secret" })).structuredContent).toEqual({
    matchCount: 0,
    total: 0,
    nextOffset: null,
    records: [],
  });
  await Effect.runPromise(
    requestSources(server.settings, {
      action: "remove",
      selection: { name: "Harbor" },
      id,
      recordCount: 2,
    }),
  );
  const replacement = await save(server, path, transcript("reimported"));
  expect(replacement).not.toEqual(id);
  expect((await read({ refs, context: "turn" })).structuredContent).toEqual({
    matchCount: 0,
    total: 3,
    nextOffset: null,
    records: refs.map((ref) => ({ ref, unavailable: true })),
  });
  await server.run("access", "revoke", "codex", "--workspace", "Harbor");
  const denied = await read({ refs: [replacement + ".R1"] });
  expect(denied.isError).toBe(true);
  expect(JSON.stringify(denied)).not.toContain("reimported");
}, 20_000);

test("import truncation and redaction remain visible on restart and neither original nor discarded text is searchable", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-truncated-"));
  let id: string;
  const body = "token=private-test " + "🚆".repeat(1024 * 1024 + 256) + "discarded";
  {
    await using server = await runtime(data.path);
    await grant(server);
    id = await save(server, join(data.path, "session.jsonl"), transcript(body));
  }
  await using server = await runtime(data.path);
  await using session = await connect(server.url, await server.headers("--workspace", "Harbor"));
  const read = async (args: Record<string, unknown>) =>
    (await session.client.callTool({ name: "read_records", arguments: args })).structuredContent;
  const ref = id + ".R1";
  const meta = { ref, truncated: true, originalBytes: Buffer.byteLength(body) };
  const result = await read({ search: "REDACTED" });
  expect(result).toMatchObject({ total: 1, records: [{ ...meta, shortened: true }] });
  expect(JSON.stringify(result)).not.toContain("private-test");
  const full = await read({ refs: [ref] });
  expect(full).toMatchObject({ records: [{ ...meta, contentOffset: 0 }] });
  expect(full).toHaveProperty("records.0.nextContentOffset");
  expect(await read({ search: "private-test" })).toMatchObject({ total: 0 });
  expect(await read({ search: "discarded" })).toMatchObject({ total: 0 });
}, 20_000);

function splitCredentialTranscript() {
  const lines = transcript("Authorization: Bearer\nrequest-sentinel\nRetry").split("\n");
  const content = [
    "-----BEGIN PRIVATE KEY-----",
    "feedback-sentinel",
    "-----END PRIVATE KEY-----",
    "Try again",
  ].map((text) => ({ type: "text", text }));
  lines.splice(
    2,
    0,
    JSON.stringify({
      type: "event_msg",
      payload: {
        type: "item_completed",
        turn_id: "turn-0",
        item: {
          type: "McpToolCall",
          server: "rail",
          tool: "find",
          arguments: {},
          status: "completed",
          result: { content },
        },
      },
    }),
  );
  return lines.join("\n");
}

test("split credentials stay hidden from preview through stored Records and MCP", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-redaction-"));
  await using server = await runtime(data.path);
  await using session = await connect(server.url, await grant(server));
  const path = join(data.path, "selected.jsonl");
  writeFileSync(path, splitCredentialTranscript());
  const send = (body: object) => Effect.runPromise(requestImport(server.settings, body));
  const preview = await send({
    action: "preview",
    selection: { name: "Harbor" },
    transcript: { path },
  });
  const { previewId } = Schema.decodeUnknownSync(Summary)(preview);
  const page = await send({ action: "inspect", previewId, offset: 0 });
  expect(JSON.stringify(page)).not.toContain("sentinel");
  const { sourceId } = Schema.decodeUnknownSync(Saved)(
    await send({ action: "confirm", previewId }),
  );
  const saved = await server.run("sources", "show", sourceId, "--workspace", "Harbor");
  expect(saved).not.toContain("sentinel");
  expect(saved).toMatch(/Redaction [0-9]+/);
  const overview = await session.client.callTool({
    name: "read_records",
    arguments: { kinds: ["request", "feedback"] },
  });
  const categories = { redactionCategories: ["credential"] };
  expect(overview.structuredContent).toMatchObject({ records: [categories, categories] });
  const exact = await session.client.callTool({
    name: "read_records",
    arguments: { refs: [sourceId + ".R1", sourceId + ".R3"] },
  });
  expect(JSON.stringify([overview, exact])).not.toMatch(/sentinel|reason|acknowledgedWarnings/);
  expect(exact.structuredContent).toMatchObject({
    records: [
      { ...categories, content: "Authorization: Bearer\n[REDACTED]\nRetry" },
      {
        ...categories,
        content: JSON.stringify({
          content: ["[REDACTED]", "[REDACTED]", "[REDACTED]", "Try again"].map((text) => ({
            type: "text",
            text,
          })),
        }),
      },
    ],
  });
  const search = await session.client.callTool({
    name: "read_records",
    arguments: { search: "sentinel" },
  });
  expect(search.structuredContent).toMatchObject({ matchCount: 0 });
}, 20_000);

test("possible credentials stay masked and unsearchable across Workspaces", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-warning-"));
  await using server = await runtime(data.path);
  await using session = await connect(server.url, await grant(server));
  await server.run("workspace", "create", "Other");
  const path = join(data.path, "selected.jsonl");
  const value = "ref_mock_337";
  const lines = transcript("Earlier " + value, "authentication=" + value, "Retry " + value).split(
    "\n",
  );
  lines.splice(2, 0, completedCall(value, "lookup", 10, 20));
  writeFileSync(path, lines.join("\n"));
  const send = (request: object) => Effect.runPromise(requestImport(server.settings, request));
  const preview = async (name: string) =>
    Schema.decodeUnknownSync(Summary)(
      await send({ action: "preview", selection: { name }, transcript: { path } }),
    );
  const first = await preview("Harbor");
  expect(first).toMatchObject({ servers: ["[REDACTED]"] });
  const { sourceId } = Schema.decodeUnknownSync(Saved)(
    await send({ action: "confirm", previewId: first.previewId }),
  );
  const read = async (args: object) =>
    session.client.callTool({ name: "read_records", arguments: { ...args } });
  const exact = await read({ refs: [1, 2, 3, 5, 7].map((position) => sourceId + ".R" + position) });
  expect(exact.structuredContent).toMatchObject({
    records: [
      { content: "Earlier [REDACTED]", redactionCategories: ["credential"] },
      { server: "[REDACTED]" },
      { server: "[REDACTED]" },
      { content: "authentication=[REDACTED]" },
      { content: "Retry [REDACTED]" },
    ],
  });
  const matches = await read({ search: value });
  expect(matches.structuredContent).toMatchObject({ matchCount: 0 });
  expect(JSON.stringify(exact)).not.toContain(value);
  expect(JSON.stringify([matches, exact])).not.toMatch(/acknowledged|warning|possible credential/i);
  expect((await read({ search: "possible credential" })).structuredContent).toMatchObject({
    matchCount: 0,
  });
  const other = await preview("Other");
  expect(other).toMatchObject({ outcome: "created", servers: ["[REDACTED]"] });
  const saved = Schema.decodeUnknownSync(Saved)(
    await send({ action: "confirm", previewId: other.previewId }),
  );
  expect(saved.sourceId).not.toBe(sourceId);
  const output = await server.run("sources", "show", saved.sourceId, "--workspace", "Other");
  expect(output).not.toContain(value);
  expect(output).toContain("Possible credential in context");
}, 20000);

const sentinel = "fictional_sentinel";
test.each([
  {
    name: "signed download links",
    prefix: "📦 https://store.example.test/build.zip?sp=r&sig=",
    credential: sentinel + "%3D",
    suffix: "&se=2031-07-14T11:35:00Z",
    echo: sentinel + "=",
  },
  {
    name: "Set-Cookie headers",
    prefix: "Set-Cookie: ",
    credential: "sid=" + sentinel,
    suffix: "; Path=/admin; Secure; HttpOnly",
    echo: sentinel,
  },
])(
  "$name retain diagnostics without exposing credentials in stored Records or MCP",
  async ({ prefix, credential, suffix, echo }) => {
    using data = mkdtempDisposableSync(join(tmpdir(), "friction-link-"));
    await using server = await runtime(data.path);
    await using session = await connect(server.url, await grant(server));
    const header = prefix + credential + suffix;
    const safe = prefix + "[REDACTED]" + suffix;
    const id = await save(
      server,
      join(data.path, "selected.jsonl"),
      transcript("Earlier " + sentinel, header, "Retry " + echo),
    );
    const shown = await server.run("sources", "show", id, "--workspace", "Harbor");
    expect(shown).not.toContain(sentinel);
    expect(shown).toContain(safe);
    const exact = await session.client.callTool({
      name: "read_records",
      arguments: { refs: [id + ".R1", id + ".R3", id + ".R5"] },
    });
    expect(JSON.stringify(exact)).not.toContain(sentinel);
    expect(exact.structuredContent).toMatchObject({
      records: [
        { content: "Earlier [REDACTED]" },
        { content: safe, redactionCategories: ["credential"] },
        { content: "Retry [REDACTED]" },
      ],
    });
    const search = await session.client.callTool({
      name: "read_records",
      arguments: { search: sentinel },
    });
    expect(search.structuredContent).toMatchObject({ matchCount: 0 });
  },
  20000,
);

test("a masked credential document protects copies in saved Records and MCP search", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-nested-"));
  await using server = await runtime(data.path);
  await using session = await connect(server.url, await grant(server));
  const token = "synthetic_figure_7129";
  const input = transcript(
    "Callback echoed " + token,
    "credentials: " + JSON.stringify({ token }),
    "Retry " + token,
  );
  const id = await save(server, join(data.path, "session.jsonl"), input);
  const read = async (args: Record<string, unknown>) =>
    (await session.client.callTool({ name: "read_records", arguments: args })).structuredContent;
  expect(await read({ search: token })).toMatchObject({ matchCount: 0, records: [] });
  expect(await read({ refs: [1, 3, 5].map((n) => id + ".R" + n) })).toMatchObject({
    records: [
      { content: "Callback echoed [REDACTED]" },
      { content: "credentials: [REDACTED]" },
      { content: "Retry [REDACTED]" },
    ],
  });
}, 20_000);
