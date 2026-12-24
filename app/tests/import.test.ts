import { spawnSync } from "node:child_process";
import { mkdtempDisposableSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect, Schema } from "effect";
import { beforeAll, expect, test, vi } from "vite-plus/test";
import { execute } from "@friction/cli";
import { importRuntime, sessionId, transcript } from "../testing/imports.ts";
import { prepareScanner } from "@friction/ingestion/testing";

beforeAll(prepareScanner, 90_000);

const ticket = Schema.decodeUnknownSync(Schema.Struct({ previewId: Schema.String }));

test("import resolves the Workspace before opening a transcript and rejects caller-supplied Records", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-review-"));
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const { cli, send, preview, path } = yield* importRuntime(data.path);
        expect(yield* Effect.flip(preview())).toMatch(/Unknown Workspace/);
        yield* cli("workspace", "create", "Harbor");
        expect(yield* Effect.flip(preview())).toMatch(/readable, regular Codex transcript/);
        writeFileSync(path, transcript("First"));
        expect(
          yield* Effect.flip(
            send({
              action: "preview",
              selection: { name: "Harbor" },
              transcript: { path },
              records: [],
            }),
          ),
        ).toMatch(/Invalid Workspace operation/);
        expect(yield* preview()).toMatchObject({ outcome: "created", added: 2 });
      }),
    ),
  );
}, 20_000);

test("the developer can inspect and cancel a preview without collecting a Source", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-review-"));
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const { cli, send, preview, path } = yield* importRuntime(data.path);
        yield* cli("workspace", "create", "Harbor");
        yield* cli("access", "grant", "review", "--workspace", "Harbor");
        writeFileSync(path, transcript("Check password=private-secret"));
        const summary = yield* preview();
        expect(summary).toMatchObject({
          outcome: "created",
          workspace: "Harbor",
          clients: ["review"],
          completedTurns: 1,
          added: 2,
          sessionId,
        });
        expect(JSON.stringify(summary)).not.toContain("Check");
        const { previewId } = ticket(summary);
        const page = yield* send({ action: "inspect", previewId, offset: 0 });
        expect(page).toMatchObject({
          records: [
            { kind: "request", text: "Check password=[REDACTED]" },
            { kind: "agent", text: "Done" },
          ],
        });
        expect(JSON.stringify(page)).not.toContain("private-secret");
        expect(yield* Effect.flip(send({ action: "inspect", previewId, offset: 2 }))).toMatch(
          /position/,
        );
        yield* send({ action: "cancel", previewId });
        expect(yield* Effect.flip(send({ action: "confirm", previewId }))).toMatch(/preview/i);
        expect(yield* preview()).toMatchObject({ outcome: "created", added: 2 });
      }),
    ),
  );
}, 20000);

test("a growing transcript saves just the reviewed snapshot once and offers only new Records next time", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-review-"));
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const { cli, send, preview, path } = yield* importRuntime(data.path, true);
        yield* cli("workspace", "create", "Harbor");
        writeFileSync(path, transcript("First"));
        const { previewId } = ticket(yield* preview());
        writeFileSync(path, transcript("First", "Second"));
        const saved = yield* send({ action: "confirm", previewId });
        expect(saved).toMatchObject({ added: 2 });
        expect(yield* Effect.flip(send({ action: "confirm", previewId }))).toMatch(/preview/i);
        const append = yield* preview();
        expect(append).toMatchObject({ outcome: "appended", added: 2 });
        const page = yield* send({ action: "inspect", ...ticket(append), offset: 0 });
        expect(page).toMatchObject({
          position: 3,
          records: [{ text: "Second" }, { text: "Done" }],
        });
        const result = yield* send({ action: "confirm", ...ticket(append) });
        expect(result).toEqual(saved);
        expect(yield* preview()).toMatchObject({ outcome: "duplicate", added: 0, previewId: null });
        writeFileSync(path, transcript("Changed"));
        expect(yield* preview()).toMatchObject({ outcome: "conflict", added: 0, previewId: null });
      }),
    ),
  );
}, 20000);

test("piping confirmation cannot start an unattended Workspace import", async () => {
  const result = spawnSync(
    process.execPath,
    [join(import.meta.dirname, "../entrypoints/cli.ts"), "import", "codex", sessionId],
    { input: "save\n", encoding: "utf8", timeout: 5000 },
  );
  expect(result.status).toBe(1);
  expect(result.stderr).toMatch(/interactive terminal.*same Workspace/);
  expect(result.stderr).not.toContain(sessionId);
});

test("the terminal pages through redacted additions, defaults to cancel and honors an explicit Workspace", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-review-"));
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const { cli, path, settings, preview } = yield* importRuntime(data.path);
        yield* cli("workspace", "create", "Harbor");
        yield* cli("workspace", "link", "Harbor");
        yield* cli("workspace", "create", "Other");
        const questions: string[] = [];
        const command = (answers: string[], ...args: string[]) =>
          execute(settings, data.path, ["import", "codex", "session.jsonl", ...args], (q) =>
            Effect.sync(() => {
              questions.push(q);
              return Schema.decodeUnknownSync(Schema.String)(answers.shift());
            }),
          );
        writeFileSync(
          path,
          transcript(
            "First\u001b[2J password=private-secret",
            "Two",
            "Three",
            "Four",
            "Five",
            "Last",
          ),
        );
        expect(yield* command(["r", "n", ""])).toContain("Cancelled");
        expect(questions[0]).toMatch(/Harbor.*12 new Records.*redaction/s);
        expect(questions[1]).toMatch(/First.*REDACTED.*Five/s);
        expect(questions[1]).not.toMatch(/Last|private-secret/);
        expect(questions[1]).not.toContain("\u001b");
        expect(questions[2]).toContain("Last");
        expect(yield* preview()).toMatchObject({ outcome: "created" });
        expect(yield* command(["save"], "--workspace", "Other")).toMatch(/Saved 12.*src_.*Other/);
        expect(yield* preview()).toMatchObject({ outcome: "created" });
        const unfinished = JSON.stringify({
          type: "event_msg",
          payload: { type: "task_started", turn_id: "unfinished" },
        });
        writeFileSync(path, readFileSync(path, "utf8") + "\n" + unfinished);
        const duplicate = yield* command([], "--workspace=Other");
        expect(duplicate).toContain("Already imported");
        expect(duplicate).toContain("pending 7");
        writeFileSync(path, transcript("Changed"));
        expect(yield* Effect.flip(command([], "--workspace=Other"))).toMatch(/citations/);
      }),
    ),
  );
}, 20000);

test("inspection extends the preview deadline and expired or restarted previews cannot be confirmed", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-review-"));
  const abandoned = await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const { cli, path, preview, send } = yield* importRuntime(data.path);
        yield* cli("workspace", "create", "Harbor");
        writeFileSync(path, transcript("Review"));
        const handle = ticket(yield* preview());
        const opened = performance.now();
        using time = vi.spyOn(performance, "now");
        time.mockReturnValue(opened + 9 * 60_000);
        yield* send({ action: "inspect", ...handle, offset: 0 });
        time.mockReturnValue(opened + 11 * 60_000);
        yield* send({ action: "inspect", ...handle, offset: 0 });
        time.mockReturnValue(opened + 22 * 60_000);
        expect(yield* Effect.flip(send({ action: "confirm", ...handle }))).toMatch(/expired/);
        return ticket(yield* preview());
      }),
    ),
  );
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const { preview, send } = yield* importRuntime(data.path);
        expect(yield* Effect.flip(send({ action: "confirm", ...abandoned }))).toMatch(
          /unavailable/,
        );
        expect(yield* preview()).toMatchObject({ outcome: "created" });
      }),
    ),
  );
}, 20000);

test("MCP credentials cannot inspect or confirm, and a replaced grant invalidates the developer preview", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-review-"));
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const { cli, path, settings, preview, send } = yield* importRuntime(data.path);
        yield* cli("workspace", "create", "Harbor");
        yield* cli("workspace", "link", "Harbor");
        yield* cli("access", "grant", "codex");
        writeFileSync(path, transcript("Review"));
        const handle = ticket(yield* preview());
        const headers = Schema.decodeUnknownSync(
          Schema.fromJsonString(Schema.Struct({ Authorization: Schema.String })),
        )(yield* cli("mcp", "headers"));
        for (const body of [
          { action: "inspect", ...handle, offset: 0 },
          { action: "continue", ...handle },
          { action: "cancel", ...handle },
          { action: "confirm", ...handle },
          { action: "preview", selection: { name: "Harbor" }, transcript: { path } },
        ]) {
          const res = yield* Effect.promise(() =>
            fetch("http://127.0.0.1:" + settings.port + "/api/imports", {
              method: "POST",
              headers: { ...headers, "content-type": "application/json" },
              body: JSON.stringify(body),
            }),
          );
          expect(res.status).toBe(401);
        }
        yield* cli("access", "revoke", "codex");
        yield* cli("access", "grant", "codex");
        expect(yield* Effect.flip(send({ action: "confirm", ...handle }))).toMatch(/changed/);
        expect(yield* Effect.flip(send({ action: "inspect", ...handle, offset: 0 }))).toMatch(
          /unavailable/,
        );
        expect(yield* preview()).toMatchObject({ outcome: "created" });
        writeFileSync(path, "private-syntax-error");
        expect(yield* Effect.flip(preview())).toBe(
          "Can't read line 1 of this Codex session. A Codex session has to start with a session_meta header. Check that you chose the right file.",
        );
      }),
    ),
  );
}, 20000);

test("review keeps long multiline Records readable across screens and preserves exact MCP identifiers", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-review-"));
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const { cli, path, settings } = yield* importRuntime(data.path);
        yield* cli("workspace", "create", "Harbor");
        const lines = transcript("First line\nSecond line " + "🐈".repeat(3000) + " tail").split(
          "\n",
        );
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
                arguments: { id: "NUMBER" },
                status: "completed",
                result: { content: [{ type: "text", text: "Found" }] },
              },
            },
          }).replace('"NUMBER"', "9007199254740993"),
        );
        writeFileSync(path, lines.join("\n"));
        const screens: string[] = [];
        const answers = ["r", "n", ""];
        yield* execute(settings, data.path, ["--workspace=Harbor", "import", "codex", path], (q) =>
          Effect.sync(() => {
            screens.push(q);
            return Schema.decodeUnknownSync(Schema.String)(answers.shift());
          }),
        );
        expect(screens[0]).toContain("rail");
        expect(screens[1]).toMatch(/First line\n.*Second line/);
        expect(screens[1]).not.toContain("tail");
        expect(screens[2]).toMatch(/tail.*rail.*find.*9007199254740993.*Feedback for R2.*Found/s);
        expect(screens.join("")).not.toContain("�");
      }),
    ),
  );
}, 20000);

test("an interrupted turn is visibly omitted and an oversized Record remains inspectable on its own", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-review-"));
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const { cli, path, settings, preview, send } = yield* importRuntime(data.path);
        yield* cli("workspace", "create", "Harbor");
        const lines = transcript("private-draft", "x".repeat(4 * 1024 * 1024 + 1)).split("\n");
        lines[2] = JSON.stringify({
          type: "event_msg",
          payload: { type: "turn_aborted", turn_id: "turn-0" },
        });
        writeFileSync(path, lines.join("\n"));
        const summary = yield* preview();
        expect(summary).toMatchObject({ omittedTurns: [1], completedTurns: 1, added: 3 });
        const handle = ticket(summary);
        const inspect = (offset: number) => send({ action: "inspect", ...handle, offset });
        expect(yield* inspect(0)).toMatchObject({ position: 1, records: [{ kind: "omission" }] });
        expect(yield* inspect(1)).toMatchObject({
          position: 2,
          records: [{ kind: "request", truncated: true, originalBytes: 4194305 }],
        });
        expect(yield* inspect(2)).toMatchObject({ position: 3, records: [{ kind: "agent" }] });
        yield* send({ action: "cancel", ...handle });
        const questions: string[] = [];
        const answers = ["r", "n", ""];
        yield* execute(settings, data.path, ["import", "codex", path, "--workspace=Harbor"], (q) =>
          Effect.sync(() => {
            questions.push(q);
            return Schema.decodeUnknownSync(Schema.String)(answers.shift());
          }),
        );
        expect(questions[0]).toContain("omitted 1");
        expect(questions[1]).toContain("Omitted interrupted turn");
        expect(questions[2]).toContain("4194305 original bytes · TRUNCATED");
        expect(questions.join("")).not.toContain("private-draft");
      }),
    ),
  );
}, 20000);

test("possible credentials are masked throughout review, save and append without any reveal option", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-masked-"));
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const { cli, send, preview, path } = yield* importRuntime(data.path);
        yield* cli("workspace", "create", "Harbor");
        const suspected = "ref_mock_337";
        const original = [
          "Earlier " + suspected,
          "authentication=" + suspected,
          "Retry " + suspected,
        ];
        writeFileSync(path, transcript(...original));
        const summary = yield* preview();
        expect(summary).not.toHaveProperty("warningCount");
        const handle = ticket(summary);
        const page = yield* send({ action: "inspect", ...handle, offset: 0 });
        expect(page).toMatchObject({
          records: [
            { text: "Earlier [REDACTED]" },
            { text: "Done" },
            { text: "authentication=[REDACTED]" },
            { text: "Done" },
            { text: "Retry [REDACTED]" },
            { text: "Done" },
          ],
        });
        expect(JSON.stringify({ summary, page })).not.toContain(suspected);
        for (const request of [
          { action: "warning", index: 0 },
          { action: "reveal", index: 0 },
          { action: "confirm", acknowledgeWarnings: true },
          { action: "confirm", records: [{ text: "Unreviewed" }] },
        ]) {
          expect(yield* Effect.flip(send({ ...request, ...handle }))).toMatch(
            /Invalid Workspace operation/,
          );
        }
        yield* send({ action: "cancel", ...handle });
        const fresh = yield* preview();
        expect(fresh).toMatchObject({ outcome: "created" });
        yield* send({ action: "confirm", ...ticket(fresh) });
        expect(yield* preview()).toMatchObject({ outcome: "duplicate", previewId: null });
        writeFileSync(path, transcript(...original, suspected));
        const append = ticket(yield* preview());
        expect(yield* send({ action: "inspect", ...append, offset: 0 })).toMatchObject({
          position: 7,
          records: [{ text: "[REDACTED]" }, { text: "Done" }],
        });
        expect(yield* send({ action: "confirm", ...append })).toMatchObject({ added: 2 });
        expect(yield* preview()).toMatchObject({ outcome: "duplicate" });
      }),
    ),
  );
}, 20000);

test.each([
  { name: "password", value: "123456", request: '🪁 Earlier {"code":123456}' },
  { name: "authentication", value: "ref_mock_337", request: "Earlier ref_mock_337" },
])(
  "later $name evidence identifies an earlier disclosure and leaves history intact",
  async ({ name, value, request }) => {
    using data = mkdtempDisposableSync(join(tmpdir(), "friction-history-"));
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const { cli, path, preview, send } = yield* importRuntime(data.path);
          yield* cli("workspace", "create", "Harbor");
          writeFileSync(path, transcript(request));
          const saved = yield* send({ action: "confirm", ...ticket(yield* preview()) });
          const { sourceId } = Schema.decodeUnknownSync(Schema.Struct({ sourceId: Schema.String }))(
            saved,
          );
          writeFileSync(path, transcript(request, name + "=" + value));
          const conflict = yield* preview();
          expect(conflict).toMatchObject({
            outcome: "conflict",
            previewId: null,
            added: 0,
            disclosureRefs: [sourceId + ".R1"],
          });
          expect(JSON.stringify(conflict)).not.toContain(value);
          expect(yield* cli("sources", "show", sourceId, "--workspace", "Harbor")).toContain(value);
        }),
      ),
    );
  },
  20000,
);

test("prior disclosure cites saved copies even when a reimport shifts or drops turns", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-history-"));
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const { cli, path, preview, send } = yield* importRuntime(data.path);
        yield* cli("workspace", "create", "Harbor");
        const value = "synthetic_figure_7129";
        const echo = "Earlier " + value;
        const encoded = String.raw`Callback {"id":"synthetic\u005ffigure_7129"}`;
        const publicText = "Public project ID";
        writeFileSync(path, transcript(echo, publicText, encoded));
        const saved = yield* send({ action: "confirm", ...ticket(yield* preview()) });
        const { sourceId } = Schema.decodeUnknownSync(Schema.Struct({ sourceId: Schema.String }))(
          saved,
        );
        const credential = "token=" + value;
        for (const turns of [
          ["New first turn", echo, publicText, encoded, credential],
          [credential],
          [publicText, credential],
          ["authentication=" + value],
        ]) {
          writeFileSync(path, transcript(...turns));
          const conflict = yield* preview();
          expect(conflict).toMatchObject({
            outcome: "conflict",
            previewId: null,
            added: 0,
            disclosureRefs: [sourceId + ".R1", sourceId + ".R5"],
          });
          expect(JSON.stringify(conflict)).not.toContain(value);
        }
        // A mask in the same position is not evidence that the old value was a credential.
        for (const turns of [
          ["Changes only", "token=unrelated_mock"],
          ["Earlier token=unrelated_mock"],
        ]) {
          writeFileSync(path, transcript(...turns));
          expect(yield* preview()).toMatchObject({ outcome: "conflict", disclosureRefs: [] });
        }
        expect(yield* cli("sources", "show", sourceId, "--workspace", "Harbor")).toContain(echo);
      }),
    ),
  );
}, 20000);

test("prior disclosure checks Actions, joined Feedback and agent replies while skipping saved masks", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-feedback-"));
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const { cli, path, preview, send } = yield* importRuntime(data.path);
        yield* cli("workspace", "create", "Harbor");
        const lines = transcript("Check token=synthetic_hidden").split("\n");
        const content = ["Earlier alpha", "beta heard"].map((text) => ({ type: "text", text }));
        const item = {
          type: "McpToolCall",
          server: "rail",
          tool: "find",
          status: "completed",
          arguments: { route: "express" },
          result: { content },
        };
        const event = (call: typeof item & { error?: { message: string } }) =>
          JSON.stringify({
            type: "event_msg",
            payload: { type: "item_completed", turn_id: "turn-0", item: call },
          });
        lines.splice(2, 0, event(item), event({ ...item, error: { message: "Incomplete" } }));
        writeFileSync(path, lines.join("\n"));
        const saved = yield* send({ action: "confirm", ...ticket(yield* preview()) });
        const { sourceId } = Schema.decodeUnknownSync(Schema.Struct({ sourceId: Schema.String }))(
          saved,
        );
        for (const [credential, positions] of [
          ["alpha\nbeta", [3, 5]],
          [item.server, [2, 4]],
          [item.tool, [2, 4]],
          [item.arguments.route, [2, 4]],
          ["Done", [6]],
        ] as const) {
          writeFileSync(
            path,
            transcript("Updated token=[REDACTED]", JSON.stringify({ token: credential })),
          );
          expect(yield* preview()).toMatchObject({
            outcome: "conflict",
            disclosureRefs: positions.map((position) => sourceId + ".R" + position),
          });
        }
      }),
    ),
  );
}, 20000);

test("concurrent HTTP requests can consume an authorized preview only once", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-consent-"));
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const { cli, send, preview, path } = yield* importRuntime(data.path);
        yield* cli("workspace", "create", "Harbor");
        writeFileSync(path, transcript("First"));
        const { previewId } = ticket(yield* preview());
        const confirm = send({ action: "confirm", previewId }).pipe(
          Effect.match({ onSuccess: () => "saved", onFailure: (reason) => reason }),
        );
        const results = yield* Effect.all([confirm, confirm], { concurrency: 2 });
        expect(results).toContain("saved");
        expect(results).toContainEqual(expect.stringMatching(/unavailable or expired/));
        expect(yield* preview()).toMatchObject({ outcome: "duplicate" });
      }),
    ),
  );
}, 20000);
