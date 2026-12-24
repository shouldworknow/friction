import { hash } from "node:crypto";
import { mkdirSync, mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { authorizeRead, developer } from "@friction/access/testing";
import { openCodexImports } from "@friction/ingestion";
import { prepareScanner } from "@friction/ingestion/testing";
import { RedactedRecord, SourceId } from "@friction/sources/core";
import { Effect, Exit, Schema, Scope } from "effect";
import { beforeAll, expect, test, vi } from "vite-plus/test";
import { openDatabase } from "../testing/sources.ts";

const sessionId = "0ea2a176-c725-43fc-9d79-eab51264b182";

const providerValue =
  "ghp_" +
  hash("sha256", "friction synthetic token", "base64")
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(0, 36);
function rollout(externalId: string) {
  const event = (type: string, data: object) =>
    JSON.stringify({
      type: "event_msg",
      payload: { type, turn_id: "one", thread_id: sessionId, ...data },
    });
  const item = (entry: unknown) => event("item_completed", { item: entry });
  return (
    [
      JSON.stringify({ type: "session_meta", payload: { id: sessionId } }),
      item({
        type: "UserMessage",
        content: [{ type: "text", text: "Look it up 🪁 " + providerValue }],
      }),
      item({
        type: "McpToolCall",
        server: "rail",
        tool: "find",
        status: "completed",
        arguments: { token: "private-token", authentication: "private-reference" },
        result: {
          content: [{ type: "text", text: "Some rows hidden" }],
          structuredContent: { id: "NUMBER", password: "private-secret" },
        },
      }).replace('"NUMBER"', externalId),
      event("task_complete", { last_agent_message: "Done" }),
    ].join("\n") + "\n"
  );
}

function tail(text = "Retry private-reference") {
  return (
    JSON.stringify({
      type: "event_msg",
      payload: {
        type: "item_completed",
        turn_id: "two",
        thread_id: sessionId,
        item: { type: "UserMessage", content: [{ type: "text", text }] },
      },
    }) +
    "\n" +
    JSON.stringify({
      type: "event_msg",
      payload: { type: "task_complete", turn_id: "two", last_agent_message: "OK" },
    }) +
    "\n"
  );
}

const Page = Schema.Struct({ position: Schema.Int, records: Schema.NonEmptyArray(RedactedRecord) });
const Saved = Schema.Struct({ sourceId: SourceId, added: Schema.Int });
const requirePreviewId = Schema.decodeUnknownSync(Schema.NonEmptyString);
const authorizeImport = (workspaceId: string) =>
  developer.authorize("ingestion.importCodex", workspaceId);

async function openImports() {
  await using setup = new AsyncDisposableStack();
  const data = setup.use(mkdtempDisposableSync(join(tmpdir(), "friction-ingest-")));
  const database = setup.use(await openDatabase());
  const scope = Effect.runSync(Scope.make());
  setup.defer(() => Effect.runPromise(Scope.close(scope, Exit.void)));
  const imports = await database.run(Scope.provide(openCodexImports(), scope));
  const opened = setup.move();

  type Authorize = Parameters<typeof imports.preview>[1];
  type Transcript = Parameters<typeof imports.preview>[3];
  type Step = Parameters<typeof imports.review>[1];
  const path = join(data.path, "selected.jsonl");

  const act = (step: Step, authorize: Authorize = authorizeImport) =>
    database.run(imports.review(authorize, step));

  async function createWorkspace() {
    const workspace = await database.createWorkspace();
    const { name } = workspace;

    const preview = (transcript: Transcript, authorize: Authorize = authorizeImport) =>
      database.run(
        imports.preview(
          developer.installation("workspaces.resolve"),
          authorize,
          { type: "name", name },
          transcript,
        ),
      );

    function previewFile(contents: string) {
      writeFileSync(path, contents);
      return preview({ type: "file", path });
    }

    async function review(contents: string) {
      const previewId = requirePreviewId((await previewFile(contents)).previewId);
      return {
        previewId,
        inspect: async (offset = 0) =>
          Schema.decodeUnknownSync(Page)(await act({ action: "inspect", previewId, offset })),
        confirm: async () =>
          Schema.decodeUnknownSync(Saved)(await act({ action: "confirm", previewId })),
      };
    }

    return { ...workspace, preview, previewFile, review };
  }

  return { act, createWorkspace, [Symbol.asyncDispose]: () => opened.disposeAsync() };
}

let imports: Awaited<ReturnType<typeof openImports>>;

beforeAll(async () => {
  await prepareScanner();
  imports = await openImports();

  return () => imports[Symbol.asyncDispose]();
}, 90_000);

const session = rollout("9007199254740993");

test.for([
  { name: "a Workspace read", permission: authorizeRead("workspace", "sources.read") },
  {
    name: "another developer action",
    permission: developer.authorize("sources.remove", "workspace"),
  },
])("authorization for $name can't open an import", async ({ permission }) => {
  const workspace = await imports.createWorkspace();

  await expect(
    // @ts-expect-error Both the type and the runtime check must reject unrelated permissions.
    workspace.preview({ type: "file", path: "missing" }, () => permission),
  ).rejects.toMatch(/developer/i);
});

test("a session can be selected by its ID", async ({ onTestFinished }) => {
  using home = mkdtempDisposableSync(join(tmpdir(), "friction-home-"));
  vi.stubEnv("CODEX_HOME", home.path);
  onTestFinished(() => {
    vi.unstubAllEnvs();
  });
  mkdirSync(join(home.path, "sessions"));
  writeFileSync(
    join(home.path, "sessions", `rollout-2026-12-22T00-00-00-${sessionId}.jsonl`),
    session,
  );
  const workspace = await imports.createWorkspace();

  expect(await workspace.preview({ type: "session", sessionId })).toMatchObject({
    outcome: "created",
    sessionId,
    servers: ["rail"],
  });
});

test("inspecting shows masked Records and says why they were masked", async () => {
  const workspace = await imports.createWorkspace();
  const { inspect } = await workspace.review(session);

  const page = await inspect();

  expect(page.records[0]).toMatchObject({
    text: "Look it up 🪁 [REDACTED]",
    redactions: [{ category: "credential", reason: "Recognized provider credential" }],
  });
  expect(page.records[1]).toMatchObject({
    payloadJson: '{"token":"[REDACTED]","authentication":"[REDACTED]"}',
  });
  expect(JSON.stringify(page)).not.toContain(providerValue);
  expect(JSON.stringify(page)).not.toContain("private-");
});

test("nothing is saved until the import is confirmed", async () => {
  const workspace = await imports.createWorkspace();
  const { inspect, confirm } = await workspace.review(session);
  await inspect();
  expect(await workspace.listSources()).toEqual([]);

  await confirm();

  expect(await workspace.listSources()).toHaveLength(1);
});

test("the saved Source holds exactly the Records that were reviewed", async () => {
  const workspace = await imports.createWorkspace();
  const first = await workspace.review(session);
  const reviewed = await first.inspect();
  const { sourceId } = await first.confirm();
  const next = await workspace.review(session + tail());
  const added = await next.inspect();
  await next.confirm();

  const saved = await workspace.readSource(sourceId);

  expect(saved?.records).toEqual(
    [...reviewed.records, ...added.records].map((record, index) => ({
      ...record,
      position: index + 1,
      ref: `${sourceId}.R${index + 1}`,
      importerVersion: "2",
      redactionVersion: "15",
    })),
  );
});

test("a session that continues during the review is saved as it was reviewed", async () => {
  const workspace = await imports.createWorkspace();
  const { confirm } = await workspace.review(session);
  await workspace.previewFile(session + tail());

  expect(await confirm()).toMatchObject({ added: 4 });
});

test("a credential from earlier in the session is masked in the Records added later", async () => {
  const workspace = await imports.createWorkspace();
  const { sourceId } = await (await workspace.review(session)).confirm();
  const { inspect, confirm } = await workspace.review(session + tail("Retry private-reference"));

  expect((await inspect()).records[0]).toMatchObject({ text: "Retry [REDACTED]" });
  expect(await confirm()).toEqual({ sourceId, added: 2 });
});

test("large numbers are saved exactly, so a change in the last digit is a conflict", async () => {
  const workspace = await imports.createWorkspace();
  const { sourceId } = await (await workspace.review(session)).confirm();

  const { outcome } = await workspace.previewFile(rollout("9007199254740992"));

  expect(outcome).toBe("conflict");
  expect(JSON.stringify(await workspace.readRecord(sourceId + ".R3"))).toMatch(
    /Some rows hidden.*9007199254740993/,
  );
});

test.for(["password=`demo_tide`", "**Password:** demo_tide", 'password=["demo_tide"]'])(
  "%s cites the saved Record that exposed the password and leaves it unchanged",
  async (assignment) => {
    const workspace = await imports.createWorkspace();
    const original = session.replace("Some rows hidden", "echo demo_tide");
    const { sourceId } = await (await workspace.review(original)).confirm();
    const ref = sourceId + ".R3";
    const before = await workspace.readRecord(ref);
    expect(JSON.stringify(before)).toContain("echo demo_tide");

    const summary = await workspace.previewFile(original + tail(assignment));

    expect(summary).toMatchObject({
      outcome: "conflict",
      disclosureRefs: [ref],
      previewId: null,
    });
    expect(JSON.stringify(summary)).not.toContain("demo_tide");
    expect(await workspace.readRecord(ref)).toEqual(before);
  },
);

test("a preview can be inspected from any of its Records", async () => {
  const workspace = await imports.createWorkspace();
  const { inspect } = await workspace.review(session);

  expect(await inspect(3)).toMatchObject({ position: 4, records: [{ text: "Done" }] });
});

test.for([-1, 0.5, Number.NaN, 4])("a preview can't be inspected from %s", async (offset) => {
  const workspace = await imports.createWorkspace();
  const { inspect } = await workspace.review(session);

  await expect(inspect(offset)).rejects.toMatch(/position/);
});

test("continuing keeps the preview open", async () => {
  const workspace = await imports.createWorkspace();
  const { previewId, confirm } = await workspace.review(session);

  expect(await imports.act({ action: "continue", previewId })).toEqual({ active: true });

  expect(await confirm()).toMatchObject({ added: 4 });
});

test("a cancelled preview can't be confirmed", async () => {
  const workspace = await imports.createWorkspace();
  const { previewId, confirm } = await workspace.review(session);

  expect(await imports.act({ action: "cancel", previewId })).toEqual({ cancelled: true });

  await expect(confirm()).rejects.toMatch(/unavailable/);
  expect(await workspace.listSources()).toEqual([]);
});

test("a preview can be confirmed only once", async () => {
  const workspace = await imports.createWorkspace();
  const { confirm } = await workspace.review(session);
  await confirm();

  await expect(confirm()).rejects.toMatch(/unavailable/);
});

test("permission for another Workspace is checked before the transcript is opened", async () => {
  const workspace = await imports.createWorkspace();
  const other = await imports.createWorkspace();

  await expect(
    workspace.preview({ type: "file", path: "missing" }, () => authorizeImport(other.id)),
  ).rejects.toMatch(/authorization/i);
});

test.for([
  { action: "inspect", offset: 0 },
  { action: "continue" },
  { action: "cancel" },
  { action: "confirm" },
] as const)("permission for another Workspace can't $action the preview", async (step) => {
  const workspace = await imports.createWorkspace();
  const other = await imports.createWorkspace();
  const { previewId, confirm } = await workspace.review(session);

  await expect(
    imports.act({ ...step, previewId }, () => authorizeImport(other.id)),
  ).rejects.toMatch(/authorization/i);

  expect(await workspace.listSources()).toEqual([]);
  expect(await confirm()).toMatchObject({ added: 4 });
  expect(await other.listSources()).toEqual([]);
});
