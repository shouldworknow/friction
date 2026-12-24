import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { readFileSync, mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect, Schema } from "effect";
import { beforeAll, expect, test } from "vite-plus/test";
import { requestSources } from "@friction/cli/testing";
import { executeCli } from "../entrypoints/cli.ts";
import { execute } from "@friction/cli";
import { importRuntime, sessionId, transcript } from "../testing/imports.ts";
import { prepareScanner } from "@friction/ingestion/testing";

beforeAll(prepareScanner, 90_000);

type Runtime = Effect.Success<ReturnType<typeof importRuntime>>;
const save = Effect.fn(function* ({ preview, send }: Runtime) {
  const { previewId } = Schema.decodeUnknownSync(Schema.Struct({ previewId: Schema.String }))(
    yield* preview(),
  );
  const created = yield* send({ action: "confirm", previewId });
  return Schema.decodeUnknownSync(Schema.Struct({ sourceId: Schema.String }))(created).sourceId;
});

test("sources list resolves the project or override and lists only metadata in that Workspace", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-sources-"));
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const app = yield* importRuntime(data.path);
        const { cli, path } = app;
        expect(yield* Effect.flip(cli("sources", "list"))).toContain("cli.ts' init");
        yield* cli("workspace", "create", "Harbor");
        yield* cli("workspace", "create", "Other");
        yield* cli("workspace", "link", "Harbor");
        writeFileSync(path, transcript("private conversation"));
        const id = yield* save(app);
        const listed = yield* cli("sources", "list");
        expect(listed).toContain("Workspace Harbor");
        expect(listed).toContain(id);
        expect(listed).toContain(sessionId);
        expect(listed).toContain("2 Records");
        expect(listed).not.toContain("private conversation");
        const other = yield* cli("--workspace=Other", "sources", "list");
        expect(other).toContain("No Sources");
        expect(other).not.toContain(id);
        expect(yield* cli("sources", "list")).toEqual(listed);
      }),
    ),
  );
}, 20000);

function redirectedCommand(cwd: string, port: number, id: string) {
  return (action: string) =>
    promisify(execFile)(
      process.execPath,
      [join(import.meta.dirname, "../entrypoints/cli.ts"), "--dev", "sources", action, id],
      {
        cwd,
        env: {
          ...process.env,
          FRICTION_DEV_PORT: String(port),
          FRICTION_DEV_DATA_DIR: cwd,
        },
        timeout: 8000,
      },
    );
}

test("show reads redacted, ordered Records by stable reference after restart without the transcript", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-sources-"));
  const id = await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const app = yield* importRuntime(data.path, true);
        yield* app.cli("workspace", "create", "Harbor");
        yield* app.cli("workspace", "create", "Other");
        yield* app.cli("workspace", "link", "Harbor");
        writeFileSync(
          app.path,
          transcript(
            "First password=private-secret\u001b[2J",
            "Two",
            "Three",
            "Four",
            "Five",
            "Last",
          ),
        );
        const saved = yield* save(app);
        writeFileSync(app.path, "unavailable");
        return saved;
      }),
    ),
  );
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const { cli, settings } = yield* importRuntime(data.path, true);
        const run = redirectedCommand(data.path, settings.port, id);
        yield* Effect.promise(() => expect(run("remove")).rejects.toThrow(/interactive terminal/));
        const { stdout: shown } = yield* Effect.promise(() => run("show"));
        expect(shown).toContain("Workspace Harbor");
        expect(shown).toContain(sessionId);
        expect(shown).toContain("12 Records");
        expect(shown).toContain(id + ".R1 · Turn 1 · Line 2");
        expect(shown).toContain(id + ".R12 · Turn 6 · Line 13");
        expect(shown).toMatch(/First password=\[REDACTED\].*Last.*Agent \(final\)  Done/s);
        expect(shown).not.toContain("private-secret");
        expect(shown).not.toContain("\u001b");
        expect(yield* Effect.flip(cli("sources", "show", id, "--workspace", "Other"))).toMatch(
          /not found.*Other.*cli\.ts' --dev sources list --workspace='Other'/is,
        );
      }),
    ),
  );
}, 30000);

test("removal requires confirmation, preserves the transcript and second copy, and retires old citations", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-remove-"));
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const app = yield* importRuntime(data.path);
        const { cli, path, settings, send } = app;
        yield* cli("workspace", "create", "Harbor");
        yield* cli("workspace", "create", "Other");
        yield* cli("workspace", "link", "Harbor");
        const input = transcript("Review this");
        writeFileSync(path, input);
        const id = yield* save(app);
        const other = yield* save({
          ...app,
          preview: () =>
            send({ action: "preview", selection: { name: "Other" }, transcript: { path } }),
        });
        const prompts: string[] = [];
        const remove = (answer: string, ...args: string[]) =>
          execute(settings, data.path, ["sources", "remove", id, ...args], (q) =>
            Effect.sync(() => {
              prompts.push(q);
              return answer;
            }),
          );
        expect(yield* Effect.flip(remove("remove", "--workspace", "Other"))).toMatch(/not found/);
        expect(prompts).toEqual([]);
        expect(yield* remove("")).toContain("Cancelled");
        expect(prompts[0]).toContain("Workspace Harbor");
        expect(prompts[0]).toContain("2 Records");
        expect(prompts[0]).toMatch(/citations/);
        expect(prompts[0]).not.toContain("Review this");
        expect(yield* cli("sources", "show", id)).toContain(id + ".R1");
        expect(yield* remove("remove")).toContain("Removed " + id);
        expect(readFileSync(path, "utf8")).toEqual(input);
        expect(yield* cli("sources", "list")).toContain("No Sources");
        expect(yield* cli("sources", "show", other, "--workspace=Other")).toContain(other + ".R1");
        const replacement = yield* save(app);
        expect(replacement).not.toEqual(id);
        expect(yield* Effect.flip(cli("sources", "show", id))).toMatch(/not found/);
        expect(yield* Effect.flip(remove("remove"))).toMatch(/not found/);
      }),
    ),
  );
}, 20000);

test("confirmation cannot delete unreviewed additions or follow a relink", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-remove-"));
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const app = yield* importRuntime(data.path);
        const { cli, path, settings } = app;
        yield* cli("workspace", "create", "Harbor");
        yield* cli("workspace", "create", "Other");
        yield* cli("workspace", "link", "Harbor");
        writeFileSync(path, transcript("First"));
        const id = yield* save(app);
        const removeAfter = (change: Effect.Effect<string, string>) =>
          execute(settings, data.path, ["sources", "remove", id], () =>
            change.pipe(Effect.as("remove"), Effect.orDie),
          );
        writeFileSync(path, transcript("First", "Added"));
        expect(yield* Effect.flip(removeAfter(save(app)))).toMatch(/changed/);
        expect(yield* cli("sources", "show", id)).toContain("Added");
        expect(yield* Effect.flip(removeAfter(cli("workspace", "link", "Other")))).toMatch(
          /not found/,
        );
        expect(yield* cli("sources", "show", id, "--workspace", "Harbor")).toContain("Added");
      }),
    ),
  );
}, 20000);

test("MCP grants cannot use the developer Source operations and an override cannot cross Workspace boundaries", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-sources-"));
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const app = yield* importRuntime(data.path);
        const { cli, path, settings } = app;
        yield* cli("workspace", "create", "Harbor");
        yield* cli("workspace", "create", "Other");
        yield* cli("workspace", "link", "Harbor");
        yield* cli("access", "grant", "codex");
        writeFileSync(path, transcript("First"));
        const id = yield* save(app);
        const headers = Schema.decodeUnknownSync(
          Schema.fromJsonString(Schema.Struct({ Authorization: Schema.String })),
        )(yield* cli("mcp", "headers"));
        const selection = { name: "Harbor" };
        for (const request of [
          { action: "list", selection },
          { action: "describe", id, selection },
          { action: "show", id, selection, position: 1, through: 2 },
          { action: "remove", id, selection, recordCount: 2 },
        ]) {
          const res = yield* Effect.promise(() =>
            fetch("http://127.0.0.1:" + settings.port + "/api/sources", {
              method: "POST",
              headers: { ...headers, "content-type": "application/json" },
              body: JSON.stringify(request),
            }),
          );
          expect(res.status).toBe(401);
        }
        for (const body of [
          { action: "show", position: 1, through: 2 },
          { action: "remove", recordCount: 2 },
        ]) {
          const fail = yield* Effect.flip(
            requestSources(settings, {
              ...body,
              id,
              selection: { name: "Other" },
            }),
          );
          expect(fail).toMatch(/not found/);
          expect(fail).not.toContain("Harbor");
        }
        expect(yield* cli("sources", "list")).toContain(id);
      }),
    ),
  );
}, 20000);

test("malformed operations and ambiguous overrides fail before contacting the server", async () => {
  for (const args of [
    [],
    ["show"],
    ["show", "bad.R1"],
    ["show", "src_" + sessionId + ".R0"],
    ["show", "src_" + sessionId + ".R01"],
    ["show", "src_" + sessionId + ".R9007199254740993"],
    ["show", "src_" + sessionId + ".R2suffix"],
    ["remove", "src_" + sessionId + ".R1"],
    ["remove", sessionId],
    ["show", "src_123"],
    ["remove", "codex-" + sessionId],
    ["list", "extra"],
    ["list", "--workspace=A", "--workspace=B"],
    ["list", "--workspace="],
    ["remove", "--yes"],
  ]) {
    expect(
      await Effect.runPromise(Effect.flip(executeCli("unused", ["sources", ...args]))),
    ).toContain("Usage");
  }
});

test("large saved Records travel on separate pages without losing the next reference", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-large-"));
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const app = yield* importRuntime(data.path);
        yield* app.cli("workspace", "create", "Harbor");
        writeFileSync(app.path, transcript("x".repeat(70 * 1024), "Last"));
        const id = yield* save(app);
        const page = yield* requestSources(app.settings, {
          action: "show",
          id,
          selection: { name: "Harbor" },
          position: 1,
          through: 4,
        });
        expect(page).toHaveLength(1);
        const saved = yield* app.cli("sources", "show", id, "--workspace=Harbor");
        expect(saved).toContain(id + ".R2");
        expect(saved).toContain("Last");
        expect(saved).toContain(id + ".R4");
      }),
    ),
  );
}, 20000);

test("paging stops on request and ignores Records appended during inspection", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-page-"));
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const app = yield* importRuntime(data.path);
        const { cli, path, settings } = app;
        yield* cli("workspace", "create", "Harbor");
        const initial = ["First", "Two", "Three", "Four", "Five", "Last"];
        writeFileSync(path, transcript(...initial));
        const id = yield* save(app);
        const args = ["sources", "show", id, "--workspace", "Harbor"];
        const closed = yield* execute(settings, data.path, args, () => Effect.succeed(""));
        expect(closed).toMatch(/Closed Source/);
        writeFileSync(path, transcript(...initial, "Added"));
        const end = yield* execute(settings, data.path, args, (q) => {
          expect(q).toContain(id + ".R10");
          expect(q).not.toContain("Last");
          return save(app).pipe(Effect.as("n"), Effect.orDie);
        });
        expect(end).toContain("Last");
        expect(end).not.toContain("Added");
        expect(yield* cli("sources", "list", "--workspace", "Harbor")).toContain("14 Records");
      }),
    ),
  );
}, 20000);

const toolCall = (server: string) =>
  JSON.stringify({
    type: "event_msg",
    payload: {
      turn_id: "turn-0",
      type: "item_completed",
      started_at_ms: 30,
      completed_at_ms: 90,
      item: {
        type: "McpToolCall",
        server,
        tool: "find",
        arguments: { query: "confidential" },
        status: "completed",
        result: { content: [{ type: "text", text: "personal result" }] },
      },
    },
  });

test("the Source catalog identifies saved sessions by time and MCP server without exposing arguments", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-catalog-"));
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const app = yield* importRuntime(data.path);
        yield* app.cli("workspace", "create", "Harbor");
        yield* app.cli("workspace", "link", "Harbor");
        const lines = transcript("Look up tickets").split("\n");
        lines.splice(2, 0, toolCall("trains"), toolCall("booking"), toolCall("trains"));
        writeFileSync(app.path, lines.join("\n"));
        const id = yield* save(app);
        const listed = yield* app.cli("sources", "list");
        expect(listed).toContain("1970-01-01T00:00:00.030Z");
        expect(listed).toContain("1970-01-01T00:00:00.090Z");
        expect(listed).toContain("booking, trains");
        expect(listed.match(/trains/g)).toHaveLength(1);
        expect(listed).not.toMatch(/Look up|confidential|personal result/);
        const shown = yield* app.cli("sources", "show", id);
        expect(shown).toContain("booking, trains");
        expect(shown).toContain("Feedback for R2");
        expect(shown).toContain("personal result");
        // The three concurrent Actions precede their Feedback in timestamp order.
        const cited = yield* app.cli("sources", "show", id + ".R5");
        expect(cited).toContain(id + ".R5");
        expect(cited).toContain("Feedback for R2");
        expect(cited).toContain("personal result");
        expect(cited).not.toMatch(/Look up tickets|confidential|\.R[46]/);
      }),
    ),
  );
}, 20000);
