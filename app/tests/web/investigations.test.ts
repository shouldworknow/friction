import { randomUUID } from "node:crypto";
import { inWorkspace, withoutPermission } from "@friction/access/testing";
import { Effect } from "effect";
import { SqlClient } from "effect/sql";
import { beforeAll, expect, test } from "vite-plus/test";
import { answer, lookup, lookupResult, request, session } from "../../testing/sources.ts";
import { investigationIn, openWebData } from "../../testing/web-data.ts";

let server: Awaited<ReturnType<typeof openWebData>>;

beforeAll(async () => {
  server = await openWebData();

  return () => server[Symbol.asyncDispose]();
}, 30_000);

/** A Workspace with two Sources, in the order that an analyst gets them. */
async function openWorkspace() {
  const workspace = await server.createWorkspace();
  const planning = await workspace.importSession(session(request, lookup, lookupResult, answer));
  const asking = await workspace.importSession({
    ...session({ ...request, text: "What is left?" }, { ...answer, turn: 1 }),
    externalId: randomUUID(),
  });
  return { workspace, planning: planning.source.id, asking: asking.source.id };
}

const finding = {
  title: "The agent looked before it planned",
  summary: "One agent looked the cycle up first.",
  whatHappened: [],
  exceptions: [],
  whyItMatters: "It planned the right cycle.",
  whatMightHelp: null,
};

test("an Investigation is listed and shown with its Findings and what they cite", async () => {
  const { data } = server;
  const { workspace, planning, asking } = await openWorkspace();
  const evidence = [`${planning}.R3`, `${asking}.R2`, `${planning}.R2`, `${planning}.R3`];
  const { id, startedAt } = await server.investigated(workspace.id, {
    question: "Do agents look first?",
    sources: [asking, planning],
    findings: [
      {
        ...finding,
        whatHappened: [{ statement: "It called find.", evidence }],
        exceptions: [{ statement: "One didn't.", evidence: [`${asking}.R1`] }],
      },
    ],
  });

  const about = {
    id,
    question: "Do agents look first?",
    analyst: "codex",
    progress: "finished",
    startedAt,
  };
  expect(await data.investigations(workspace.name)).toMatchObject([
    { ...about, sources: 2, findings: 1 },
  ]);

  const shown = investigationIn(await data.investigation(workspace.name, id));

  const titles = new Map<string, string>([
    [planning, "Plan the cycle"],
    [asking, "What is left?"],
  ]);
  const numbered = shown.sources.map((source) => source.id);
  const planned = numbered.indexOf(planning) + 1;
  const asked = numbered.indexOf(asking) + 1;
  expect(planned + asked).toBe(3);
  expect(shown).toMatchObject({
    ...about,
    sources: numbered.map((source) => ({
      id: source,
      summary: { title: titles.get(source) },
    })),
    findings: [
      {
        ...finding,
        whatHappened: [
          {
            statement: "It called find.",
            cited: [
              { source: planned, records: [2, 3] },
              { source: asked, records: [2] },
            ],
          },
        ],
        exceptions: [{ statement: "One didn't.", cited: [{ source: asked, records: [1] }] }],
      },
    ],
  });
});

test("a removed Source keeps its number in the Investigations that examined it", async () => {
  const { data } = server;
  const { workspace, planning, asking } = await openWorkspace();
  const { id } = await server.investigated(workspace.id, { findings: [] });
  await workspace.remove({ id: planning, recordCount: 4 });

  const shown = investigationIn(await data.investigation(workspace.name, id));

  expect(shown.sources.map(({ id: source, summary }) => [source, summary?.id])).toEqual(
    expect.arrayContaining([
      [planning, undefined],
      [asking, asking],
    ]),
  );
});

test("a deleted Investigation is gone, and deleting it again does no harm", async () => {
  const { data } = server;
  const { workspace } = await openWorkspace();
  const { id } = await server.investigated(workspace.id, { findings: [] });

  expect(await data.deleteInvestigation(workspace.name, id)).toBeUndefined();

  expect(await data.investigations(workspace.name)).toEqual([]);
  expect(await data.investigation(workspace.name, id)).toBeUndefined();
  expect(await data.deleteInvestigation(workspace.name, id)).toBeUndefined();
});

test("an address that names no Investigation of the Workspace finds nothing", async () => {
  const { data } = server;
  const { workspace } = await openWorkspace();
  const { id } = await server.investigated(workspace.id, { findings: [] });
  const other = await server.createWorkspace();

  expect(await data.investigation(other.name, id)).toBeUndefined();
  expect(await data.deleteInvestigation(other.name, id)).toBeUndefined();
  expect(await data.investigation(workspace.name, "inv_other")).toBeUndefined();
  expect(await data.investigations(randomUUID())).toBeUndefined();
  expect(await data.investigation(workspace.name, id)).toMatchObject({ id });
});

test("what this version can't read says to update Friction, and not that something went wrong", async () => {
  const { data } = server;
  const { workspace, planning } = await openWorkspace();
  const { id } = await server.investigated(workspace.id, { findings: [] });
  const spoil = Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`insert into source_records
      (source_id, position, record, importer_version, redaction_version)
      values (${planning}, 5, '{"kind": "dream", "turn": 1, "line": 1}', '1', '2')`;
    yield* sql`insert into investigation_findings (investigation_id, position, finding)
      values (${id}, 1, '{"title": "Agents guess"}')`;
  });
  await server.run(inWorkspace(withoutPermission(workspace.id), spoil));

  const record = {
    problem: "This version of Friction can’t read one of the saved records. Update Friction.",
  };
  expect(await data.source(workspace.name, planning)).toEqual(record);
  expect(await data.records(workspace.name, planning, [5])).toEqual(record);
  expect(await data.investigation(workspace.name, id)).toEqual({
    problem:
      "This version of Friction can’t read all that was saved of this investigation and its comparisons. Update Friction.",
  });
});
