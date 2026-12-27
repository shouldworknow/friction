import { randomUUID } from "node:crypto";
import { mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inspect } from "node:util";
import { PermissionRefused } from "@friction/access/core";
import { developer } from "@friction/access/testing";
import {
  listInvestigations,
  listRemovedSources,
  removeSourceAndInvestigations,
  reviewSourceRemoval,
  startInvestigation,
  stopInvestigation,
} from "@friction/investigations";
import type { InvestigationId } from "@friction/investigations/core";
import type { SourceId } from "@friction/sources/core";
import { Effect } from "effect";
import { SqlClient } from "effect/sql";
import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vite-plus/test";
import { installEndlessAnalyst, investigated } from "../../testing/analyses.ts";
import { run, runAsOwner } from "../../testing/database.ts";
import {
  answer,
  followUp,
  importSession,
  openDatabase,
  request,
  session,
} from "../../testing/sources.ts";
import { createWorkspace } from "../../testing/workspaces.ts";

let database: Awaited<ReturnType<typeof openDatabase>>;

beforeAll(async () => {
  database = await openDatabase();

  return () => database[Symbol.asyncDispose]();
}, 30_000);

let logged: string[];
beforeEach(() => {
  logged = [];
  vi.spyOn(console, "log").mockImplementation((...line) => void logged.push(inspect(line)));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

type Workspace = { readonly id: string; readonly name: string };

const reviewing = ({ id }: Workspace) => ({
  list: developer.authorize("investigations.list", id),
  read: developer.authorize("investigations.read", id),
});
const removing = ({ id }: Workspace) => ({
  remove: developer.authorize("sources.remove", id),
  delete: developer.authorize("investigations.delete", id),
  read: developer.authorize("investigations.read", id),
});

/** Removes a Source of two Records, with the Investigations that someone chose. */
const removal = (workspace: Workspace, id: SourceId, ...investigations: InvestigationId[]) =>
  removeSourceAndInvestigations(removing(workspace), id, {
    selection: { type: "name", name: workspace.name },
    recordCount: 2,
    investigations,
  });

const citing = (...sources: SourceId[]) => ({
  title: "The agent planned at once",
  summary: "It happened in one session.",
  whatHappened: [
    { statement: "It answered.", evidence: sources.map((source) => `${source}.R2` as const) },
  ],
  exceptions: [],
  whyItMatters: "It saved time.",
  whatMightHelp: null,
});

/** A Workspace with two Sources of two Records each. */
async function openWorkspace() {
  const workspace = await database.createWorkspace();
  const { source } = await workspace.importSession(session(request, answer));
  const other = await workspace.importSession({
    ...session(request, answer),
    externalId: randomUUID(),
  });
  return {
    ...workspace,
    source: source.id,
    other: other.source.id,
    investigated: (...findings: object[]) => database.run(investigated(workspace.id, { findings })),
    sources: async () => (await workspace.listSources()).map(({ id }) => id),
    investigations: async () => {
      const permission = developer.authorize("investigations.list", workspace.id);
      return (await database.run(listInvestigations(permission))).map(({ id }) => id);
    },
  };
}

/** Starts an Investigation of the Workspace that goes on until it's stopped. */
async function underWay({ id: workspace }: Workspace) {
  const analyst = installEndlessAnalyst();
  const id = await database.run(
    startInvestigation(
      {
        investigate: developer.authorize("investigations.start", workspace),
        read: developer.authorize("sources.read", workspace),
      },
      {
        sources: undefined,
        question: undefined,
        analyst: "codex",
        agentHome: undefined,
        hidden: [],
      },
    ),
  );
  return {
    id,
    [Symbol.asyncDispose]: async () => {
      const permission = developer.authorize("investigations.stop", workspace);
      await database.run(stopInvestigation(permission, id));
      analyst[Symbol.dispose]();
    },
  };
}

test("a review of a removal names the Findings that cite the Source", async () => {
  const workspace = await openWorkspace();
  const { id } = await workspace.investigated(
    citing(workspace.source),
    citing(workspace.other),
    citing(workspace.other, workspace.source),
  );
  await workspace.investigated(citing(workspace.other));

  const review = await database.run(reviewSourceRemoval(reviewing(workspace), workspace.source));

  expect(review).toEqual({
    investigations: [
      { id, findings: 3, citing: ["The agent planned at once", "The agent planned at once"] },
    ],
    isUnderWay: false,
  });
});

test("a review of a removal can't mix Workspaces", async () => {
  const workspace = await openWorkspace();
  const elsewhere = await openWorkspace();

  const mixed = { ...reviewing(workspace), list: reviewing(elsewhere).list };

  await expect(database.run(reviewSourceRemoval(mixed, workspace.source))).rejects.toBeInstanceOf(
    PermissionRefused,
  );
});

test("a review of a removal says when an Investigation could still come to cite the Source", async () => {
  const workspace = await openWorkspace();
  await using _ = await underWay(workspace);

  expect(await database.run(reviewSourceRemoval(reviewing(workspace), workspace.source))).toEqual({
    investigations: [],
    isUnderWay: true,
  });
});

test("a removal deletes the chosen Investigations, and answers with those that still cite the Source", async () => {
  const workspace = await openWorkspace();
  const chosen = await workspace.investigated(citing(workspace.source));
  const kept = await workspace.investigated(citing(workspace.source));

  const removed = await database.run(removal(workspace, workspace.source, chosen.id));

  expect(removed).toEqual({
    deleted: 1,
    remaining: [{ id: kept.id, findings: 1, citing: ["The agent planned at once"] }],
  });
  expect(await workspace.sources()).toEqual([workspace.other]);
  expect(await workspace.investigations()).toEqual([kept.id]);
});

test("an Investigation that can't be deleted stays, and the rest of the removal goes on", async () => {
  const workspace = await openWorkspace();
  const chosen = await workspace.investigated(citing(workspace.source));
  await using stuck = await underWay(workspace);

  const removed = await database.run(removal(workspace, workspace.source, stuck.id, chosen.id));

  expect(removed).toEqual({ deleted: 1, remaining: [] });
  expect(await workspace.sources()).toEqual([workspace.other]);
  expect(await workspace.investigations()).toEqual([stuck.id]);
  expect(logged.join("\n")).toContain("investigations.delete failed unexpectedly");
});

test("a removal succeeds even if Friction can't check which Findings still cite the Source", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-source-removal-"));
  await runAsOwner(
    data.path,
    Effect.flatMap(
      SqlClient.SqlClient,
      (sql) => sql`revoke select on investigation_findings from friction_app`,
    ),
  );

  const removed = await run(
    data.path,
    Effect.gen(function* () {
      const workspace = yield* createWorkspace("Harbor");
      const { source } = yield* importSession(workspace, session(request, answer));
      return yield* removal(workspace, source.id);
    }),
  );

  expect(removed).toEqual({ deleted: 0, remaining: null });
  expect(logged.join("\n")).toContain("investigations.read failed unexpectedly");
}, 30_000);

test("a removal that is out of date deletes nothing", async () => {
  const workspace = await openWorkspace();
  const { id } = await workspace.investigated(citing(workspace.source));
  await workspace.importSession(session(request, answer, followUp));

  await expect(database.run(removal(workspace, workspace.source, id))).rejects.toMatchObject({
    _tag: "StaleRemoval",
  });

  expect(await workspace.sources()).toContain(workspace.source);
  expect(await workspace.investigations()).toEqual([id]);
});

test("removing a Source that the Workspace doesn't have deletes nothing", async () => {
  const workspace = await openWorkspace();
  const elsewhere = await openWorkspace();
  const { id } = await workspace.investigated(citing(workspace.source));

  expect(await database.run(removal(workspace, elsewhere.source, id))).toBeUndefined();

  expect(await elsewhere.sources()).toContain(elsewhere.source);
  expect(await workspace.investigations()).toEqual([id]);
});

test("a removal can't delete what another Workspace holds", async () => {
  const workspace = await openWorkspace();
  const elsewhere = await openWorkspace();
  const { id } = await elsewhere.investigated(citing(elsewhere.source));

  const mixed = removeSourceAndInvestigations(
    { ...removing(workspace), delete: removing(elsewhere).delete },
    workspace.source,
    {
      selection: { type: "name", name: workspace.name },
      recordCount: 2,
      investigations: [id],
    },
  );

  await expect(database.run(mixed)).rejects.toBeInstanceOf(PermissionRefused);
  expect(await workspace.sources()).toContain(workspace.source);
  expect(await elsewhere.investigations()).toEqual([id]);
});

test("an Investigation's removed Sources are those that the Workspace no longer has", async () => {
  const workspace = await openWorkspace();
  const investigation = await workspace.investigated();
  const permission = developer.authorize("sources.list", workspace.id);

  expect(await database.run(listRemovedSources(permission, investigation))).toEqual([]);
  await workspace.remove({ id: workspace.source, recordCount: 2 });

  expect(await database.run(listRemovedSources(permission, investigation))).toEqual([
    workspace.source,
  ]);
});
