import { Effect, Schema } from "effect";
import { requestImport, requestSources, Saved, Summary } from "@friction/cli/testing";
import { randomUUID } from "node:crypto";
import { mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, expect, test } from "vite-plus/test";
import { connect, runtime } from "../testing/mcp.ts";
import { openWorkspace } from "../testing/reader.ts";
import { completedCall, save, grant } from "../testing/sessions.ts";
import { transcript } from "../testing/imports.ts";
import { prepareScanner } from "@friction/ingestion/testing";

beforeAll(prepareScanner, 90_000);

test("a Source found with list_sources opens by its ID", async () => {
  await using workspace = await openWorkspace();
  const id = await workspace.importSession(transcript("First request"));

  expect(await workspace.listSources()).toMatchObject({ sources: [{ id }] });
  expect(await workspace.readRecords({ sourceIds: [id] })).toMatchObject({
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
}, 20_000);

test("a connected agent sees turns saved since its last read", async () => {
  await using workspace = await openWorkspace();
  const id = await workspace.importSession(transcript("First request"));
  expect(await workspace.readRecords({ sourceIds: [id] })).toMatchObject({ total: 2 });

  await workspace.importSession(transcript("First request", "Follow up"));

  expect(await workspace.readRecords({ sourceIds: [id] })).toMatchObject({
    total: 4,
    records: [
      { ref: id + ".R1" },
      { ref: id + ".R2" },
      { ref: id + ".R3", turn: 2, content: "Follow up" },
      { ref: id + ".R4" },
    ],
  });
}, 20_000);

test("only successful reads count as using the grant", async () => {
  await using workspace = await openWorkspace();
  const id = await workspace.importSession(transcript("First request"));

  await workspace.refusal({ refs: ["missing"] });
  expect(await workspace.accessStatus()).toContain("Never");

  await workspace.readRecords({ refs: [id + ".R9"] });
  expect(await workspace.accessStatus()).toMatch(/Last successful tool call \d{4}-/);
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
