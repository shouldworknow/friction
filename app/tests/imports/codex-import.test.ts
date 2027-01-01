import { hash } from "node:crypto";
import { mkdirSync, mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Developer } from "@friction/access";
import { PermissionRefused } from "@friction/access/core";
import { asDeveloper, developer, readerIn } from "@friction/access/testing";
import { openSessionImports } from "@friction/ingestion";
import { NoSuchAddition, PreviewUnavailable } from "@friction/ingestion/core";
import { prepareScanner } from "@friction/ingestion/testing";
import { Effect, Exit, Schema, Scope } from "effect";
import { beforeAll, expect, test, vi } from "vite-plus/test";
import { openDatabase } from "../../testing/sources.ts";
import { endingAtLookup } from "../../testing/workspaces.ts";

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

/** The developer as an earlier request knew them. */
const departedDeveloper = () => Effect.runPromise(asDeveloper(Effect.succeed));

const requirePreviewId = Schema.decodeUnknownSync(Schema.NonEmptyString);

async function openImports() {
  await using setup = new AsyncDisposableStack();
  const data = setup.use(mkdtempDisposableSync(join(tmpdir(), "friction-ingest-")));
  const database = setup.use(await openDatabase());
  const scope = Effect.runSync(Scope.make());
  setup.defer(() => Effect.runPromise(Scope.close(scope, Exit.void)));
  const imports = await database.run(Scope.provide(openSessionImports(), scope));
  const opened = setup.move();

  type Transcript = Parameters<typeof imports.preview>[3];
  const path = join(data.path, "selected.jsonl");

  const reviewing = (previewId: string, importer: Developer = developer) => ({
    inspect: (offset = 0) => database.run(imports.reviews.inspect(importer, previewId, offset)),
    read: () => database.run(imports.reviews.read(importer, previewId, [1])),
    keepOpen: () => database.run(imports.reviews.keepOpen(importer, previewId)),
    cancel: () => database.run(imports.reviews.cancel(importer, previewId)),
    confirm: () => database.run(imports.reviews.confirm(importer, previewId)),
  });

  async function createWorkspace() {
    const workspace = await database.createWorkspace();
    const { name } = workspace;

    const preview = (transcript: Transcript, importer: Developer = developer) =>
      database.run(imports.preview(importer, { type: "name", name }, "codex", transcript));

    function previewFile(contents: string) {
      writeFileSync(path, contents);
      return preview({ type: "file", path });
    }

    async function review(contents: string) {
      const previewId = requirePreviewId((await previewFile(contents)).previewId);
      return { previewId, ...reviewing(previewId) };
    }

    const place = { agentHome: data.path, directory: data.path };
    const sessions = (importer: Developer) =>
      database.run(imports.sessions(importer, { type: "name", name }, "codex", place));

    /** Requests that end once the Workspace is found, before anything says they may import. */
    const ending = {
      preview: (transcript: Transcript) =>
        database.run(
          endingAtLookup(name, (importer, selection) =>
            imports.preview(importer, selection, "codex", transcript),
          ),
        ),
      sessions: () =>
        database.run(
          endingAtLookup(name, (importer, selection) =>
            imports.sessions(importer, selection, "codex", place),
          ),
        ),
    };

    return { ...workspace, preview, review, sessions, ending };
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

test("an agent that reads a Workspace can't open an import there or list sessions", async () => {
  const workspace = await imports.createWorkspace();
  const reader = readerIn(workspace.id);

  // @ts-expect-error Both the type and the runtime check must refuse an agent.
  await expect(workspace.sessions(reader)).rejects.toBeInstanceOf(PermissionRefused);

  await expect(
    // @ts-expect-error Both the type and the runtime check must refuse an agent.
    workspace.preview({ type: "file", path: "missing" }, reader),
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
      redactionVersion: "25",
    })),
  );
});

test.for([-1, 0.5, Number.NaN])("a preview can't be inspected from %s", async (offset) => {
  const workspace = await imports.createWorkspace();
  const { inspect } = await workspace.review(session);

  await expect(inspect(offset)).rejects.toBeInstanceOf(NoSuchAddition);
});

test("permission to import is checked before a transcript is opened or sessions are listed", async () => {
  const { ending } = await imports.createWorkspace();

  await expect(ending.preview({ type: "file", path: "missing" })).rejects.toBeInstanceOf(
    PermissionRefused,
  );
  await expect(ending.sessions()).rejects.toBeInstanceOf(PermissionRefused);
});

test.for(["inspect", "read", "keepOpen", "cancel", "confirm"] as const)(
  "a developer whose request ended can't %s the preview",
  async (method) => {
    const workspace = await imports.createWorkspace();
    const { previewId, confirm } = await workspace.review(session);

    await expect(
      imports.reviewing(previewId, await departedDeveloper())[method](),
    ).rejects.toBeInstanceOf(PermissionRefused);

    expect(await workspace.listSources()).toEqual([]);
    expect(await confirm()).toMatchObject({ added: 4 });
  },
);

test("a review that ends while permission to save it is checked isn't saved", async () => {
  const workspace = await imports.createWorkspace();
  const { previewId, cancel } = await workspace.review(session);
  let cancelled: Promise<void> | undefined;
  const { confirm } = imports.reviewing(previewId, {
    ...developer,
    in: (workspaceId) => {
      cancelled = cancel();
      return developer.in(workspaceId);
    },
  });

  await expect(confirm()).rejects.toBeInstanceOf(PreviewUnavailable);

  await cancelled;
  expect(await workspace.listSources()).toEqual([]);
});
