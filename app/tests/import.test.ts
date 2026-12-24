import { spawnSync } from "node:child_process";
import { mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { prepareScanner } from "@friction/ingestion/testing";
import { Effect, Schema } from "effect";
import { beforeAll, expect, test, vi } from "vite-plus/test";
import { interruptFirstTurn, openImports } from "../testing/import-reviews.ts";
import { importRuntime, sessionId, transcript } from "../testing/imports.ts";

let server: Awaited<ReturnType<typeof openImports>>;

beforeAll(async () => {
  await prepareScanner();
  server = await openImports();

  return () => server[Symbol.asyncDispose]();
}, 90_000);

test("an unknown Workspace is reported before the transcript is opened", async () => {
  const project = await server.createProject();
  const request = { ...project.previewRequest, transcript: { path: "/missing.jsonl" } };

  await expect(server.send({ ...request, selection: { name: "Unknown" } })).rejects.toMatch(
    /Unknown Workspace/,
  );
  await expect(server.send(request)).rejects.toMatch(/readable, regular Codex transcript/);
});

test("a session that can't be read is explained by line, without quoting it", async () => {
  const project = await server.createProject();

  await expect(project.preview("private-syntax-error")).rejects.toBe(
    "Can't read line 1 of this Codex session. A Codex session has to start with a session_meta header. Check that you chose the right file.",
  );
});

test("a caller can't add its own Records to a preview", async () => {
  const project = await server.createProject();
  project.write(transcript("First"));

  await expect(server.send({ ...project.previewRequest, records: [] })).rejects.toMatch(
    /Invalid Workspace operation/,
  );
});

test.for([
  { action: "warning", index: 0 },
  { action: "reveal", index: 0 },
  { action: "confirm", acknowledgeWarnings: true },
  { action: "confirm", records: [{ text: "Unreviewed" }] },
])("a review can't be bypassed with %o", async (request) => {
  const project = await server.createProject();
  const { previewId } = await project.review(transcript("password=private-secret"));

  await expect(server.send({ ...request, previewId })).rejects.toMatch(
    /Invalid Workspace operation/,
  );
});

test("a preview describes what would be saved without quoting it", async () => {
  const project = await server.createProject();
  await project.cli("access", "grant", "review");
  project.write(transcript("Check password=private-secret"));

  const summary = await server.send(project.previewRequest);

  expect(summary).toMatchObject({
    outcome: "created",
    workspace: project.workspace,
    clients: ["review"],
    completedTurns: 1,
    added: 2,
    sessionId,
  });
  expect(summary).not.toHaveProperty("warningCount");
  expect(JSON.stringify(summary)).not.toMatch(/Check|private-secret/);
});

test("a credential is masked wherever the session repeats it", async () => {
  const project = await server.createProject();
  const { inspect } = await project.review(
    transcript("Earlier ref_mock_337", "authentication=ref_mock_337", "Retry ref_mock_337"),
  );

  const page = await inspect();

  expect(page).toMatchObject({
    records: [
      { kind: "request", text: "Earlier [REDACTED]" },
      { kind: "agent", text: "Done" },
      { kind: "request", text: "authentication=[REDACTED]" },
      { kind: "agent", text: "Done" },
      { kind: "request", text: "Retry [REDACTED]" },
      { kind: "agent", text: "Done" },
    ],
  });
  expect(JSON.stringify(page)).not.toContain("ref_mock_337");
});

test("a credential seen earlier in the session is masked in the Records added later", async () => {
  const project = await server.createProject();
  await project.save("authentication=ref_mock_337");
  const { inspect } = await project.review(
    transcript("authentication=ref_mock_337", "ref_mock_337"),
  );

  expect(await inspect()).toMatchObject({
    position: 3,
    records: [{ text: "[REDACTED]" }, { text: "Done" }],
  });
});

test("inspecting past the last Record explains which positions are valid", async () => {
  const project = await server.createProject();
  const { inspect } = await project.review(transcript("First"));

  await expect(inspect(2)).rejects.toMatch(/position/);
});

test("a cancelled preview can't be confirmed and saves nothing", async () => {
  const project = await server.createProject();
  const review = await project.review(transcript("First"));

  await review.cancel();

  await expect(review.confirm()).rejects.toMatch(/preview/i);
  expect(await project.preview(transcript("First"))).toMatchObject({ outcome: "created" });
});

test("confirming saves what was reviewed, even if the session has continued", async () => {
  const project = await server.createProject();
  const { confirm } = await project.review(transcript("First"));
  project.write(transcript("First", "Second"));

  expect(await confirm()).toMatchObject({ added: 2 });
});

test("a continued session adds only its new Records to the same Source", async () => {
  const project = await server.createProject();
  const { sourceId } = await project.save("First");
  const continued = transcript("First", "Second");
  expect(await project.preview(continued)).toMatchObject({ outcome: "appended", added: 2 });
  const { inspect, confirm } = await project.review(continued);

  expect(await inspect()).toMatchObject({
    position: 3,
    records: [{ text: "Second" }, { text: "Done" }],
  });
  expect(await confirm()).toEqual({ sourceId, added: 2 });
});

test.for([
  { session: "unchanged session", request: "First", outcome: "duplicate" },
  { session: "session with a different history", request: "Changed", outcome: "conflict" },
])("an $session is a $outcome with nothing to confirm", async ({ request, outcome }) => {
  const project = await server.createProject();
  await project.save("First");

  expect(await project.preview(transcript(request))).toMatchObject({
    outcome,
    added: 0,
    previewId: null,
  });
});

test("simultaneous confirmations save the session once", async () => {
  const project = await server.createProject();
  const { confirm } = await project.review(transcript("First"));

  const results = await Promise.allSettled([confirm(), confirm()]);

  expect(results.map(({ status }) => status).toSorted()).toEqual(["fulfilled", "rejected"]);
  expect(results).toContainEqual({
    status: "rejected",
    reason: expect.stringMatching(/unavailable or expired/) as unknown,
  });
  expect(await project.preview(transcript("First"))).toMatchObject({ outcome: "duplicate" });
});

test("a preview expires ten minutes after it was last inspected", async () => {
  const project = await server.createProject();
  const { inspect, confirm } = await project.review(transcript("First"));
  const opened = performance.now();
  using clock = vi.spyOn(performance, "now");
  const waitUntilMinute = (minute: number) => clock.mockReturnValue(opened + minute * 60_000);

  waitUntilMinute(9);
  await inspect();
  waitUntilMinute(18);
  await inspect();
  waitUntilMinute(29);

  await expect(confirm()).rejects.toMatch(/expired/);
});

test("a preview doesn't survive a restart", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-restart-"));
  const Preview = Schema.Struct({ previewId: Schema.String });
  const beforeRestart = Effect.gen(function* () {
    const { cli, path, preview } = yield* importRuntime(data.path);
    yield* cli("workspace", "create", "Harbor");
    writeFileSync(path, transcript("First"));
    return Schema.decodeUnknownSync(Preview)(yield* preview());
  });
  const { previewId } = await Effect.runPromise(Effect.scoped(beforeRestart));

  const afterRestart = Effect.gen(function* () {
    const { send } = yield* importRuntime(data.path);
    return yield* send({ action: "confirm", previewId });
  });

  await expect(Effect.runPromise(Effect.scoped(afterRestart))).rejects.toMatch(/unavailable/);
}, 20_000);

async function openClient() {
  const project = await server.createProject();
  await project.cli("access", "grant", "codex");
  const { Authorization } = Schema.decodeUnknownSync(
    Schema.fromJsonString(Schema.Struct({ Authorization: Schema.String })),
  )(await project.cli("mcp", "headers"));

  const requestImport = (body: object) =>
    fetch(`http://127.0.0.1:${server.settings.port}/api/imports`, {
      method: "POST",
      headers: { Authorization, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  return { ...project, requestImport };
}

test("a client's credential can't start an import", async () => {
  const client = await openClient();
  client.write(transcript("First"));

  expect((await client.requestImport(client.previewRequest)).status).toBe(401);
});

test.for([
  { action: "inspect", offset: 0 },
  { action: "continue" },
  { action: "cancel" },
  { action: "confirm" },
])("a client's credential can't $action an open preview", async (request) => {
  const client = await openClient();
  const { previewId } = await client.review(transcript("First"));

  expect((await client.requestImport({ ...request, previewId })).status).toBe(401);
});

test("replacing a grant ends the preview", async () => {
  const project = await server.createProject();
  await project.cli("access", "grant", "codex");
  const { inspect, confirm } = await project.review(transcript("First"));

  await project.cli("access", "revoke", "codex");
  await project.cli("access", "grant", "codex");

  await expect(confirm()).rejects.toMatch(/changed/);
  await expect(inspect()).rejects.toMatch(/unavailable/);
});

test("an interrupted turn is left out and marked", async () => {
  const project = await server.createProject();
  const interrupted = interruptFirstTurn(transcript("private-draft", "Second"));
  expect(await project.preview(interrupted)).toMatchObject({
    omittedTurns: [1],
    completedTurns: 1,
    added: 3,
  });
  const { inspect } = await project.review(interrupted);

  const page = await inspect();

  expect(page).toMatchObject({
    records: [{ kind: "omission" }, { kind: "request", text: "Second" }, { kind: "agent" }],
  });
  expect(JSON.stringify(page)).not.toContain("private-draft");
});

test("a Record that's too large is shortened and gets a page of its own", async () => {
  const project = await server.createProject();
  const oversized = "x".repeat(4 * 1024 * 1024 + 1);
  const { inspect } = await project.review(transcript("First", oversized));

  expect(await inspect(0)).toMatchObject({ position: 1, records: [{}, {}] });
  expect(await inspect(2)).toMatchObject({
    position: 3,
    records: [{ kind: "request", truncated: true, originalBytes: 4194305 }],
  });
  expect(await inspect(3)).toMatchObject({ position: 4, records: [{ kind: "agent" }] });
});

test("an import can't be confirmed through a pipe", () => {
  const result = spawnSync(
    process.execPath,
    [join(import.meta.dirname, "../entrypoints/cli.ts"), "import", "codex", sessionId],
    { input: "save\n", encoding: "utf8", timeout: 5000 },
  );

  expect(result.status).toBe(1);
  expect(result.stderr).toMatch(/interactive terminal.*same Workspace/);
  expect(result.stderr).not.toContain(sessionId);
});
