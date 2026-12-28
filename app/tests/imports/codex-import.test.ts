import { hash } from "node:crypto";
import { mkdirSync, mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PermissionRefused } from "@friction/access/core";
import { authorizeRead, developer } from "@friction/access/testing";
import { openSessionImports } from "@friction/ingestion";
import { NoSuchAddition, PreviewUnavailable } from "@friction/ingestion/core";
import { prepareScanner } from "@friction/ingestion/testing";
import { Effect, Exit, Schema, Scope } from "effect";
import { beforeAll, expect, test, vi } from "vite-plus/test";
import { openDatabase } from "../../testing/sources.ts";

const sessionId = "0ea2a176-c725-43fc-9d79-eab51264b182";

const letters = hash("sha256", "friction synthetic token", "base64").replace(/[^a-zA-Z0-9]/g, "");
const providerValue = `ghp_${letters.slice(0, 36)}`;
function completedTurn() {
  const event = (type: string, data: object) =>
    JSON.stringify({
      type: "event_msg",
      payload: { type, turn_id: "one", thread_id: sessionId, ...data },
    });
  const item = (entry: unknown) => event("item_completed", { item: entry });
  return [
    JSON.stringify({ type: "session_meta", payload: { id: sessionId } }),
    item({
      type: "UserMessage",
      content: [{ type: "text", text: `Look it up 🪁 ${providerValue}` }],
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
    }).replace('"NUMBER"', "9007199254740993"),
    event("task_complete", { last_agent_message: "Done" }),
    "",
  ].join("\n");
}

function tail(text = "Retry private-reference") {
  const said = {
    type: "event_msg",
    payload: {
      type: "item_completed",
      turn_id: "two",
      thread_id: sessionId,
      item: { type: "UserMessage", content: [{ type: "text", text }] },
    },
  };
  const finished = {
    type: "event_msg",
    payload: { type: "task_complete", turn_id: "two", last_agent_message: "OK" },
  };
  return `${JSON.stringify(said)}\n${JSON.stringify(finished)}\n`;
}

const requirePreviewId = Schema.decodeUnknownSync(Schema.NonEmptyString);
const authorizeImport = (workspaceId: string) =>
  developer.authorize("ingestion.importSession", workspaceId);

async function openImports() {
  await using setup = new AsyncDisposableStack();
  const data = setup.use(mkdtempDisposableSync(join(tmpdir(), "friction-ingest-")));
  const database = setup.use(await openDatabase());
  const scope = Effect.runSync(Scope.make());
  setup.defer(() => Effect.runPromise(Scope.close(scope, Exit.void)));
  const imports = await database.run(Scope.provide(openSessionImports(), scope));
  const opened = setup.move();

  type Authorize = Parameters<typeof imports.preview>[1];
  type Transcript = Parameters<typeof imports.preview>[4];
  const path = join(data.path, "selected.jsonl");

  const reviewing = (previewId: string, authorize: Authorize = authorizeImport) => ({
    inspect: (offset = 0) => database.run(imports.reviews.inspect(authorize, previewId, offset)),
    read: () => database.run(imports.reviews.read(authorize, previewId, [1])),
    keepOpen: () => database.run(imports.reviews.keepOpen(authorize, previewId)),
    cancel: () => database.run(imports.reviews.cancel(authorize, previewId)),
    confirm: () => database.run(imports.reviews.confirm(authorize, previewId)),
  });

  async function createWorkspace() {
    const workspace = await database.createWorkspace();
    const { name } = workspace;

    const preview = (transcript: Transcript, authorize: Authorize = authorizeImport) =>
      database.run(
        imports.preview(
          developer.installation("workspaces.resolve"),
          authorize,
          { type: "name", name },
          "codex",
          transcript,
        ),
      );

    function previewFile(contents: string) {
      writeFileSync(path, contents);
      return preview({ type: "file", path });
    }

    async function review(contents: string) {
      const previewId = requirePreviewId((await previewFile(contents)).previewId);
      return { previewId, ...reviewing(previewId) };
    }

    const sessions = (authorize: Authorize) =>
      database.run(
        imports.sessions(
          developer.installation("workspaces.resolve"),
          authorize,
          { type: "name", name },
          "codex",
          { agentHome: data.path, directory: data.path },
        ),
      );

    return { ...workspace, preview, review, sessions };
  }

  return { reviewing, createWorkspace, [Symbol.asyncDispose]: () => opened.disposeAsync() };
}

let imports: Awaited<ReturnType<typeof openImports>>;

beforeAll(async () => {
  await prepareScanner();
  imports = await openImports();

  return () => imports[Symbol.asyncDispose]();
}, 90_000);

const session = completedTurn();

test.for([
  { name: "a Workspace read", permission: authorizeRead("workspace", "sources.read") },
  {
    name: "another developer action",
    permission: developer.authorize("sources.remove", "workspace"),
  },
])("authorization for $name can't open an import or list sessions", async ({ permission }) => {
  const workspace = await imports.createWorkspace();

  // @ts-expect-error Both the type and the runtime check must reject unrelated permissions.
  await expect(workspace.sessions(() => permission)).rejects.toBeInstanceOf(PermissionRefused);

  await expect(
    // @ts-expect-error Both the type and the runtime check must reject unrelated permissions.
    workspace.preview({ type: "file", path: "missing" }, () => permission),
  ).rejects.toBeInstanceOf(PermissionRefused);
});

test("a session is found by its ID in the developer's Codex home, not the server's", async ({
  onTestFinished,
}) => {
  using home = mkdtempDisposableSync(join(tmpdir(), "friction-home-"));
  vi.stubEnv("CODEX_HOME", join(home.path, "server"));
  onTestFinished(() => {
    vi.unstubAllEnvs();
  });
  mkdirSync(join(home.path, "sessions"));
  writeFileSync(
    join(home.path, "sessions", `rollout-2026-12-22T00-00-00-${sessionId}.jsonl`),
    session,
  );
  const workspace = await imports.createWorkspace();

  const transcript = { type: "session", sessionId, agentHome: home.path } as const;
  expect(await workspace.preview(transcript)).toMatchObject({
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
      redactionVersion: "23",
    })),
  );
});

test.for([-1, 0.5, Number.NaN])("a preview can't be inspected from %s", async (offset) => {
  const workspace = await imports.createWorkspace();
  const { inspect } = await workspace.review(session);

  await expect(inspect(offset)).rejects.toBeInstanceOf(NoSuchAddition);
});

test("permission for another Workspace is checked before the transcript is opened", async () => {
  const workspace = await imports.createWorkspace();
  const other = await imports.createWorkspace();

  await expect(
    workspace.preview({ type: "file", path: "missing" }, () => authorizeImport(other.id)),
  ).rejects.toBeInstanceOf(PermissionRefused);
});

test.for(["inspect", "read", "keepOpen", "cancel", "confirm"] as const)(
  "permission for another Workspace can't %s the preview",
  async (method) => {
    const workspace = await imports.createWorkspace();
    const other = await imports.createWorkspace();
    const { previewId, confirm } = await workspace.review(session);

    await expect(
      imports.reviewing(previewId, () => authorizeImport(other.id))[method](),
    ).rejects.toBeInstanceOf(PermissionRefused);

    expect(await workspace.listSources()).toEqual([]);
    expect(await confirm()).toMatchObject({ added: 4 });
    expect(await other.listSources()).toEqual([]);
  },
);

test("a review that ends while permission to save it is checked isn't saved", async () => {
  const workspace = await imports.createWorkspace();
  const { previewId, cancel } = await workspace.review(session);
  let cancelled: Promise<void> | undefined;
  const { confirm } = imports.reviewing(previewId, (workspaceId) => {
    cancelled = cancel();
    return authorizeImport(workspaceId);
  });

  await expect(confirm()).rejects.toBeInstanceOf(PreviewUnavailable);

  await cancelled;
  expect(await workspace.listSources()).toEqual([]);
});
