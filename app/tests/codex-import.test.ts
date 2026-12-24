import { hash } from "node:crypto";
import { mkdirSync, mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { developer, authorizeRead } from "@friction/access/testing";
import { createWorkspace } from "../testing/workspaces.ts";
import { openCodexImports } from "@friction/ingestion";
import { listSources, readRecord, readSource } from "@friction/sources/testing";
import { Effect, Schema } from "effect";
import { beforeAll, expect, test, vi } from "vite-plus/test";
import { RedactedRecord, SourceId } from "@friction/sources/core";
import { run } from "../testing/database.ts";
import { prepareScanner } from "@friction/ingestion/testing";

beforeAll(prepareScanner, 90_000);

const sessionId = "0ea2a176-c725-43fc-9d79-eab51264b182";

const named = (name: string) => ({ type: "name", name }) as const;
const file = (path: string) => ({ type: "file", path }) as const;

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

test.each([
  { name: "a Workspace read", permission: authorizeRead("workspace", "sources.read") },
  {
    name: "another developer action",
    permission: developer.authorize("sources.remove", "workspace"),
  },
])(
  "authorization for $name cannot open a Codex import review",
  async ({ permission }) => {
    using data = mkdtempDisposableSync(join(tmpdir(), "friction-unauthorized-"));
    const attempt = Effect.gen(function* () {
      const { name } = yield* createWorkspace("Demo");
      const imports = yield* openCodexImports();
      return yield* imports.preview(
        developer.installation("workspaces.resolve"),
        // @ts-expect-error Both the type and the runtime check must reject unrelated permissions.
        () => permission,
        named(name),
        file("missing"),
      );
    });
    await expect(run(data.path, Effect.scoped(attempt))).rejects.toMatch(/developer/i);
  },
  20000,
);

const authorize = (workspaceId: string) =>
  developer.authorize("ingestion.importCodex", workspaceId);
const requirePreviewId = Schema.decodeUnknownSync(Schema.NonEmptyString);

const Page = Schema.Struct({ position: Schema.Int, records: Schema.NonEmptyArray(RedactedRecord) });
const Saved = Schema.Struct({ sourceId: SourceId, added: Schema.Int });

const reviews = Effect.fn(function* () {
  const imports = yield* openCodexImports();
  const inspect = (previewId: string) =>
    imports
      .review(authorize, { action: "inspect", previewId, offset: 0 })
      .pipe(Effect.map(Schema.decodeUnknownSync(Page)));
  const confirm = (previewId: string) =>
    imports
      .review(authorize, { action: "confirm", previewId })
      .pipe(Effect.map(Schema.decodeUnknownSync(Saved)));

  return { imports, inspect, confirm };
});

function expectMaskedPage(first: typeof Page.Type) {
  expect(first.records[0]).toMatchObject({
    text: "Look it up 🪁 [REDACTED]",
    redactions: [{ category: "credential", reason: "Recognized provider credential" }],
  });
  expect(first.records[1]).toMatchObject({
    payloadJson: '{"token":"[REDACTED]","authentication":"[REDACTED]"}',
  });
  expect(JSON.stringify(first)).not.toContain(providerValue);
}

test("prepares a selected session without writes, then persists exactly the redacted snapshot and appends", async ({
  onTestFinished,
}) => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-ingest-"));
  vi.stubEnv("CODEX_HOME", data.path);
  onTestFinished(() => {
    vi.unstubAllEnvs();
  });
  const sessions = join(data.path, "sessions");
  mkdirSync(sessions);
  const path = join(sessions, "rollout-2026-12-22T00-00-00-" + sessionId + ".jsonl");
  const initial = rollout("9007199254740993");
  writeFileSync(path, initial);
  const verify = Effect.gen(function* () {
    const { id, name } = yield* createWorkspace("Demo");
    const { imports, inspect, confirm } = yield* reviews();
    const resolution = developer.installation("workspaces.resolve");
    const session = { type: "session", sessionId } as const;
    const preview = yield* imports.preview(resolution, authorize, named(name), session);
    expect(preview.servers).toEqual(["rail"]);
    const first = yield* inspect(requirePreviewId(preview.previewId));
    expectMaskedPage(first);
    expect(yield* listSources(id)).toEqual([]);
    writeFileSync(path, initial + tail());
    const created = yield* confirm(requirePreviewId(preview.previewId));
    expect(created.added).toBe(4);
    const ref = created.sourceId + ".R3";
    const evidence = yield* readRecord(id, ref);
    expect(JSON.stringify(evidence)).toMatch(/Some rows hidden.*9007199254740993/);
    const fromFile = () => imports.preview(resolution, authorize, named(name), file(path));
    const resumed = yield* fromFile();
    expect(resumed.outcome).toBe("appended");
    const more = yield* inspect(requirePreviewId(resumed.previewId));
    expect(more.records[0]).toMatchObject({ text: "Retry [REDACTED]" });
    expect(yield* confirm(requirePreviewId(resumed.previewId))).toEqual({
      sourceId: created.sourceId,
      added: 2,
    });
    expect((yield* fromFile()).outcome).toBe("duplicate");
    writeFileSync(path, rollout("9007199254740992") + tail());
    expect((yield* fromFile()).outcome).toBe("conflict");
    expect(yield* readRecord(id, ref)).toEqual(evidence);
    const saved = yield* readSource(id, created.sourceId);
    expect(saved?.records).toEqual(
      [...first.records, ...more.records].map((record, index) => ({
        ...record,
        position: index + 1,
        ref: created.sourceId + ".R" + (index + 1),
        importerVersion: "2",
        redactionVersion: "15",
      })),
    );
    expect(JSON.stringify(saved)).not.toContain("private-");
    expect(JSON.stringify(saved)).not.toContain(providerValue);
  });
  await run(join(data.path, "postgres"), Effect.scoped(verify));
}, 20000);

test("later context warns about prior disclosure without rewriting saved Evidence", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-disclosure-"));
  const path = join(data.path, "selected.jsonl");
  const original = rollout("123").replace("Some rows hidden", "echo demo_tide");
  writeFileSync(path, original);
  const verify = Effect.gen(function* () {
    const { id, name } = yield* createWorkspace("Demo");
    const { imports, confirm } = yield* reviews();
    const preview = () =>
      imports.preview(
        developer.installation("workspaces.resolve"),
        authorize,
        named(name),
        file(path),
      );
    const first = yield* preview();
    const previewId = requirePreviewId(first.previewId);
    const saved = yield* confirm(previewId);
    expect(yield* Effect.flip(confirm(previewId))).toMatch(/unavailable/);
    const ref = saved.sourceId + ".R3";
    const before = yield* readRecord(id, ref);
    expect(JSON.stringify(before)).toContain("echo demo_tide");
    for (const assignment of [
      "password=`demo_tide`",
      "**Password:** demo_tide",
      'password=["demo_tide"]',
    ]) {
      writeFileSync(path, original + tail(assignment));
      const conflict = yield* preview();
      expect(conflict).toMatchObject({
        outcome: "conflict",
        disclosureRefs: [ref],
        previewId: null,
      });
      expect(JSON.stringify(conflict)).not.toContain("demo_tide");
    }
    expect(yield* readRecord(id, ref)).toEqual(before);
  });
  await run(join(data.path, "postgres"), Effect.scoped(verify));
}, 20000);

test("the developer can inspect only valid Record positions and cancel without saving", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-review-"));
  const path = join(data.path, "selected.jsonl");
  writeFileSync(path, rollout("123"));
  const verify = Effect.gen(function* () {
    const { id, name } = yield* createWorkspace("Demo");
    const imports = yield* openCodexImports();
    const resolution = developer.installation("workspaces.resolve");
    const summary = yield* imports.preview(resolution, authorize, named(name), file(path));
    const previewId = requirePreviewId(summary.previewId);
    const page = (offset: number) =>
      imports.review(authorize, { action: "inspect", offset, previewId });
    for (const offset of [-1, 0.5, Number.NaN, summary.added])
      expect(yield* Effect.flip(page(offset))).toMatch(/position/);
    expect(yield* page(3)).toMatchObject({ position: 4, records: [{ text: "Done" }] });
    expect(yield* imports.review(authorize, { action: "continue", previewId })).toEqual({
      active: true,
    });
    expect(yield* imports.review(authorize, { action: "cancel", previewId })).toEqual({
      cancelled: true,
    });
    expect(yield* Effect.flip(imports.review(authorize, { action: "confirm", previewId }))).toMatch(
      /unavailable/,
    );
    expect(yield* listSources(id)).toEqual([]);
  });
  await run(join(data.path, "postgres"), Effect.scoped(verify));
}, 20000);

test("every review step requires the original Workspace, and a denial leaves consent intact", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-review-scope-"));
  const path = join(data.path, "selected.jsonl");
  writeFileSync(path, rollout("123"));
  await run(
    join(data.path, "postgres"),
    Effect.scoped(
      Effect.gen(function* () {
        const a = yield* createWorkspace("A");
        const b = yield* createWorkspace("B");
        const imports = yield* openCodexImports();
        const other = () => authorize(b.id);
        const resolve = developer.installation("workspaces.resolve");
        const selection = named(a.name);
        expect(
          yield* Effect.flip(imports.preview(resolve, other, selection, file("missing"))),
        ).toMatch(/authorization/i);
        const summary = yield* imports.preview(resolve, authorize, selection, file(path));
        const previewId = requirePreviewId(summary.previewId);
        for (const request of [
          { action: "inspect", offset: 0 },
          { action: "continue" },
          { action: "cancel" },
          { action: "confirm" },
        ] as const) {
          expect(yield* Effect.flip(imports.review(other, { ...request, previewId }))).toMatch(
            /authorization/i,
          );
        }
        expect(yield* listSources(a.id)).toEqual([]);
        expect(yield* imports.review(authorize, { action: "confirm", previewId })).toMatchObject({
          added: 4,
        });
        expect(yield* listSources(b.id)).toEqual([]);
      }),
    ),
  );
}, 20000);
