import { randomUUID } from "node:crypto";
import { PermissionRefused } from "@friction/access/core";
import { developer, inWorkspace, withoutPermission } from "@friction/access/testing";
import {
  deleteInvestigation,
  hostInvestigations,
  investigate,
  listInvestigations,
  readInvestigation,
} from "@friction/investigations";
import { InvestigationId } from "@friction/investigations/core";
import { Effect, Exit } from "effect";
import { SqlClient } from "effect/sql";
import { beforeAll, expect, test } from "vite-plus/test";
import { answer, openDatabase, request, session } from "../../testing/sources.ts";

let database: Awaited<ReturnType<typeof openDatabase>>;

beforeAll(async () => {
  database = await openDatabase();

  return () => database[Symbol.asyncDispose]();
}, 30_000);

/** What a server that stopped during an Analysis leaves: an Investigation that never ended. */
async function leftByAStoppedServer() {
  const workspace = await database.createWorkspace();
  const id = InvestigationId.make(`inv_${randomUUID()}`);
  const started = Effect.flatMap(
    SqlClient.SqlClient,
    (sql) => sql`insert into investigations (id, workspace_id, analyst, started_at)
      values (${id}, ${workspace.id}, 'claude', '2026-02-01T10:00:00Z')`,
  );
  await database.run(inWorkspace(withoutPermission(workspace.id), started));
  return { workspace, id };
}

test("an Investigation that a stopped server left is interrupted, and can be deleted", async () => {
  const { workspace, id } = await leftByAStoppedServer();

  const listed = await database.run(
    listInvestigations(developer.authorize("investigations.list", workspace.id)),
  );
  expect(listed).toMatchObject([
    { id, question: null, progress: "interrupted", startedAt: "2026-02-01T10:00:00.000Z" },
  ]);

  const removal = developer.authorize("investigations.delete", workspace.id);
  expect(await database.run(deleteInvestigation(removal, id))).toBe(true);
  expect(await database.run(deleteInvestigation(removal, id))).toBe(false);
});

test("permission to read an Investigation doesn't allow deleting it", async () => {
  const { workspace, id } = await leftByAStoppedServer();
  const reading = developer.authorize("investigations.read", workspace.id);

  await expect(
    database.run(
      // @ts-expect-error Reading an Investigation does not authorize deleting it.
      deleteInvestigation(reading, id),
    ),
  ).rejects.toBeInstanceOf(PermissionRefused);

  expect(await database.run(readInvestigation(reading, id))).toMatchObject({ id });
});

test("an Investigation can't keep what another Workspace's Records say", async () => {
  const workspace = await database.createWorkspace();
  const other = await database.createWorkspace();
  await other.importSession(session(request, answer));

  const investigating = investigate(
    {
      investigate: developer.authorize("investigations.start", workspace.id),
      read: developer.authorize("sources.read", other.id),
    },
    { sources: undefined, question: undefined, analyst: "codex", agentHome: undefined, hidden: [] },
  );

  await expect(database.run(investigating)).rejects.toBeInstanceOf(PermissionRefused);
});

test("a server that is stopping starts no Investigation", async () => {
  const workspace = await database.createWorkspace();
  await workspace.importSession(session(request, answer));
  const { context, stop } = hostInvestigations();
  await database.run(stop);

  const investigating = investigate(
    {
      investigate: developer.authorize("investigations.start", workspace.id),
      read: developer.authorize("sources.read", workspace.id),
    },
    { sources: undefined, question: undefined, analyst: "codex", agentHome: undefined, hidden: [] },
  );

  const exit = await database.run(Effect.exit(Effect.provide(investigating, context)));
  expect(Exit.hasInterrupts(exit)).toBe(true);
  expect(
    await database.run(
      listInvestigations(developer.authorize("investigations.list", workspace.id)),
    ),
  ).toEqual([]);
});
