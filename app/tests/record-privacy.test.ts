import { randomUUID } from "node:crypto";
import { mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, expect, test } from "vite-plus/test";
import { prepareScanner } from "@friction/ingestion/testing";
import { transcript } from "../testing/imports.ts";
import { connect, runtime } from "../testing/mcp.ts";
import { openWorkspace } from "../testing/reader.ts";
import { completedCall, grant, save } from "../testing/sessions.ts";

beforeAll(prepareScanner, 90_000);

type Workspace = Awaited<ReturnType<typeof openWorkspace>>;

/** The refs of Records at these positions in a Source. */
const at = (id: string, ...positions: number[]) =>
  positions.map((position) => id + ".R" + position);

/** All that a developer in the terminal and an agent over MCP can see of a Source. */
async function everythingShown({ cli, readRecords }: Workspace, id: string) {
  return JSON.stringify([
    await cli("sources", "show", id, "--workspace", "Harbor"),
    await readRecords({ sourceIds: [id] }),
    await readRecords({ sourceIds: [id], view: "full" }),
  ]);
}

test("a citation from another Workspace looks like a missing one", async () => {
  await using workspace = await openWorkspace();
  await workspace.cli("workspace", "create", "Other");
  const own = await workspace.importSession(transcript("private task"));
  const foreign = await workspace.importSession(transcript("other secret"), "Other");
  const [foreignRef, ownRef, missingRef] = [foreign, own, "src_" + randomUUID()].map(
    (id) => id + ".R1",
  );

  const page = await workspace.readRecords({ refs: [foreignRef, ownRef, missingRef] });

  expect(page).toMatchObject({ matchCount: 1, total: 3 });
  expect(page).toHaveProperty("records.0", { ref: foreignRef, unavailable: true });
  expect(page).toHaveProperty("records.1.content", "private task");
  expect(page).toHaveProperty("records.2", { ref: missingRef, unavailable: true });
}, 20_000);

test("search doesn't reach another Workspace", async () => {
  await using workspace = await openWorkspace();
  await workspace.cli("workspace", "create", "Other");
  await workspace.importSession(transcript("other secret"), "Other");

  const page = await workspace.readRecords({ search: "secret" });

  expect(page).toEqual({ matchCount: 0, total: 0, nextOffset: null, records: [] });
}, 20_000);

test("removing a Source retires its citations, even when the session is imported again", async () => {
  await using workspace = await openWorkspace();
  const removed = await workspace.importSession(transcript("private task"));
  await workspace.removeSource(removed, 2);
  const replacement = await workspace.importSession(transcript("reimported"));
  const [ref] = at(removed, 1);

  const page = await workspace.readRecords({ refs: [ref], context: "turn" });

  expect(replacement).not.toBe(removed);
  expect(page).toEqual({
    matchCount: 0,
    total: 1,
    nextOffset: null,
    records: [{ ref, unavailable: true }],
  });
}, 20_000);

test("revoking access stops an agent that is already connected", async () => {
  await using workspace = await openWorkspace();
  const id = await workspace.importSession(transcript("private task"));
  await workspace.readRecords({ refs: at(id, 1) });

  await workspace.cli("access", "revoke", "codex", "--workspace", "Harbor");

  expect(await workspace.refusal({ refs: at(id, 1) })).not.toContain("private task");
}, 20_000);

const tooLong = "token=private-test " + "🚆".repeat(1024 * 1024 + 256) + "discarded";

test("a request cut short at import still says so after a restart", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-truncated-"));
  let id: string;
  {
    await using server = await runtime(data.path);
    await grant(server);
    id = await save(server, join(data.path, "session.jsonl"), transcript(tooLong));
  }
  await using server = await runtime(data.path);
  await using session = await connect(server.url, await server.headers("--workspace", "Harbor"));
  const refs = at(id, 1);

  const { structuredContent: page } = await session.client.callTool({
    name: "read_records",
    arguments: { refs },
  });

  expect(page).toMatchObject({
    records: [{ truncated: true, originalBytes: Buffer.byteLength(tooLong), contentOffset: 0 }],
  });
  expect(page).toHaveProperty("records.0.nextContentOffset");
}, 20_000);

test("search finds what was kept at import, not what was masked or cut off", async () => {
  await using workspace = await openWorkspace();
  await workspace.importSession(transcript(tooLong));
  const search = (text: string) => workspace.readRecords({ search: text });

  const kept = await search("REDACTED");

  expect(kept).toMatchObject({ total: 1, records: [{ truncated: true, shortened: true }] });
  expect(JSON.stringify(kept)).not.toContain("private-test");
  expect(await search("private-test")).toMatchObject({ total: 0 });
  expect(await search("discarded")).toMatchObject({ total: 0 });
}, 20_000);

/** A credential on the line after its header, and a private key in separate blocks. */
function splitCredentials() {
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

test("a credential split across lines or blocks is hidden before it's saved", async () => {
  await using workspace = await openWorkspace();

  const preview = await workspace.previewImport(splitCredentials());

  expect(JSON.stringify(preview)).toContain("[REDACTED]");
  expect(JSON.stringify(preview)).not.toContain("sentinel");
}, 20_000);

test("a credential split across lines or blocks is masked, keeping the text around it", async () => {
  await using workspace = await openWorkspace();
  const id = await workspace.importSession(splitCredentials());

  const page = await workspace.readRecords({ refs: at(id, 1, 3) });

  const blocks = ["[REDACTED]", "[REDACTED]", "[REDACTED]", "Try again"];
  const content = blocks.map((text) => ({ type: "text", text }));
  const redactionCategories = ["credential"];
  expect(page).toMatchObject({
    records: [
      { content: "Authorization: Bearer\n[REDACTED]\nRetry", redactionCategories },
      { content: JSON.stringify({ content }), redactionCategories },
    ],
  });
  expect(await everythingShown(workspace, id)).not.toContain("sentinel");
  expect(await workspace.readRecords({ search: "sentinel" })).toMatchObject({ matchCount: 0 });
}, 20_000);

const suspected = "ref_mock_337";

/** A value that only one request suggests is a credential, repeated in other places. */
function suspectedCredential() {
  const lines = transcript(
    "Earlier " + suspected,
    "authentication=" + suspected,
    "Retry " + suspected,
  );
  const [session, request, ...rest] = lines.split("\n");
  return [session, request, completedCall(suspected, "lookup", 10, 20), ...rest].join("\n");
}

test("a suspected credential is hidden before it's saved, even in a server name", async () => {
  await using workspace = await openWorkspace();

  const preview = await workspace.previewImport(suspectedCredential());

  expect(preview.summary).toMatchObject({ servers: ["[REDACTED]"] });
  expect(JSON.stringify(preview)).not.toContain(suspected);
}, 20_000);

test("a suspected credential is masked wherever it appears", async () => {
  await using workspace = await openWorkspace();
  const id = await workspace.importSession(suspectedCredential());

  const page = await workspace.readRecords({ refs: at(id, 1, 2, 3, 5, 7) });

  expect(page).toMatchObject({
    records: [
      { content: "Earlier [REDACTED]" },
      { server: "[REDACTED]" },
      { server: "[REDACTED]" },
      { content: "authentication=[REDACTED]" },
      { content: "Retry [REDACTED]" },
    ],
  });
  expect(await everythingShown(workspace, id)).not.toContain(suspected);
  expect(await workspace.readRecords({ search: suspected })).toMatchObject({ matchCount: 0 });
}, 20_000);

test("a developer sees why text was masked, but an agent sees only its category", async () => {
  await using workspace = await openWorkspace();
  const reason = "Possible credential in context";
  const id = await workspace.importSession(suspectedCredential());

  const shown = await workspace.cli("sources", "show", id, "--workspace", "Harbor");
  const page = await workspace.readRecords({ refs: at(id, 1) });

  expect(shown).toMatch(/Redaction \d+/);
  expect(shown).toContain(reason);
  expect(page).toMatchObject({ records: [{ redactionCategories: ["credential"] }] });
  expect(JSON.stringify(page)).not.toMatch(/reason|warning|possible credential/i);
  expect(await workspace.readRecords({ search: reason })).toMatchObject({ matchCount: 0 });
}, 20_000);

test("importing into a second Workspace masks the session again", async () => {
  await using workspace = await openWorkspace();
  await workspace.cli("workspace", "create", "Other");
  const first = await workspace.importSession(suspectedCredential());
  const second = await workspace.importSession(suspectedCredential(), "Other");

  const shown = await workspace.cli("sources", "show", second, "--workspace", "Other");

  expect(second).not.toBe(first);
  expect(shown).toContain("[REDACTED]");
  expect(shown).not.toContain(suspected);
}, 20_000);

const secret = "fictional_sentinel";

test.each([
  {
    name: "a signed download link",
    text: `📦 https://store.example.test/build.zip?sp=r&sig=${secret}%3D&se=2031-07-14T11:35:00Z`,
    masked: "📦 https://store.example.test/build.zip?sp=r&sig=[REDACTED]&se=2031-07-14T11:35:00Z",
    copy: secret + "=",
  },
  {
    name: "a Set-Cookie header",
    text: `Set-Cookie: sid=${secret}; Path=/admin; Secure; HttpOnly`,
    masked: "Set-Cookie: [REDACTED]; Path=/admin; Secure; HttpOnly",
    copy: secret,
  },
  {
    name: "a JSON document of credentials",
    text: `credentials: {"token":"${secret}"}`,
    masked: "credentials: [REDACTED]",
    copy: secret,
  },
])(
  "a secret in $name is masked there and wherever it's repeated",
  async ({ text, masked, copy }) => {
    await using workspace = await openWorkspace();
    const id = await workspace.importSession(
      transcript("Earlier " + secret, text, "Retry " + copy),
    );

    const page = await workspace.readRecords({ refs: at(id, 1, 3, 5) });

    expect(page).toMatchObject({
      records: [
        { content: "Earlier [REDACTED]" },
        { content: masked, redactionCategories: ["credential"] },
        { content: "Retry [REDACTED]" },
      ],
    });
    expect(await workspace.cli("sources", "show", id, "--workspace", "Harbor")).toContain(masked);
    expect(await everythingShown(workspace, id)).not.toContain(secret);
    expect(await workspace.readRecords({ search: secret })).toMatchObject({ matchCount: 0 });
  },
  20_000,
);
