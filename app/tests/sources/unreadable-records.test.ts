import { mkdtempDisposableSync } from "node:fs";
import { inspect } from "node:util";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { developer } from "@friction/access/testing";
import { prepareScanner } from "@friction/ingestion/testing";
import { sourceTimeline } from "@friction/sources";
import { Effect } from "effect";
import { SqlClient } from "effect/sql";
import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vite-plus/test";
import { run, runAsOwner } from "../../testing/database.ts";
import { transcript } from "../../testing/imports.ts";
import { connect, runtime } from "../../testing/mcp.ts";
import { grant, save } from "../../testing/sessions.ts";
import * as sources from "../../testing/sources.ts";
import { createWorkspace } from "../../testing/workspaces.ts";

let server: Awaited<ReturnType<typeof runtime>>;
let sourceId: string;

const corrupt = Effect.flatMap(
  SqlClient.SqlClient,
  (sql) => sql`update source_records set record = record || '{"text": {"private": "quote"}}'`,
);

// Only the role that owns the tables can change a saved Record, and only while no server runs.
async function openCorrupted(root: string) {
  {
    await using first = await runtime(root);
    await grant(first);
    sourceId = await save(first, join(root, "session.jsonl"), transcript("Plan the cycle"));
  }
  await runAsOwner(join(root, "postgres"), corrupt);
  return runtime(root);
}

beforeAll(async () => {
  await prepareScanner();
  const data = mkdtempDisposableSync(join(tmpdir(), "friction-unreadable-"));
  server = await openCorrupted(data.path);

  return async () => {
    await server[Symbol.asyncDispose]();
    data.remove();
  };
}, 90_000);

let output: string[];
beforeEach(() => {
  output = [];
  vi.spyOn(console, "log").mockImplementation((...line) => void output.push(inspect(line)));
});
afterEach(() => vi.restoreAllMocks());

test("a developer learns that a Record can't be read", async () => {
  const showing = server.run("sources", "show", sourceId, "--workspace", "Harbor");

  await expect(showing).rejects.toContain("can't read a saved Record");
});

test("an agent learns that a Record can't be read, and the server logs it without quoting it", async () => {
  await using session = await connect(server.url, await server.headers("--workspace", "Harbor"));

  const { isError, content } = await session.client.callTool({ name: "read_records" });

  expect(isError).toBe(true);
  expect(JSON.stringify(content)).toContain("can't read a saved Record");
  expect(output.join("\n")).toMatch(/read_records failed unexpectedly.*UnreadableRecord/su);
  expect(output.join("\n")).not.toContain("quote");
});

test("a timeline can't leave out a Record that can't be read", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-unreadable-"));
  const whole = sources.session(sources.request, sources.answer);
  const saving = Effect.gen(function* () {
    const workspace = yield* createWorkspace("Harbor");
    const { source } = yield* sources.importSession(workspace, whole);
    return { workspace, source };
  });
  const { workspace, source } = await run(data.path, saving);
  await runAsOwner(data.path, corrupt);

  const permission = developer.authorize("sources.read", workspace.id);
  const showing = run(data.path, sourceTimeline(permission, source.id));

  await expect(showing).rejects.toMatchObject({ _tag: "UnreadableRecord" });
}, 30_000);
