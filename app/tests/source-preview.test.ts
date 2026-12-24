import { randomUUID } from "node:crypto";
import { developer, recordAccess } from "@friction/access/testing";
import { removeSource } from "@friction/sources";
import { importSource } from "@friction/sources/testing";
import { Effect } from "effect";
import { SqlClient } from "effect/sql";
import { beforeAll, expect, test } from "vite-plus/test";
import { answer, followUp, openDatabase, request, session } from "../testing/sources.ts";

let database: Awaited<ReturnType<typeof openDatabase>>;

beforeAll(async () => {
  database = await openDatabase();

  return () => database[Symbol.asyncDispose]();
}, 30_000);

const conversation = session(request, answer);
const continued = session(request, answer, followUp);
const outdated = /Preview the import again/;

test("a preview shows where Records would go and who could read them", async () => {
  const workspace = await database.createWorkspace();
  await workspace.grantAccess("codex");

  expect(await workspace.preview(conversation)).toMatchObject({
    workspace: { id: workspace.id, name: workspace.name },
    clients: ["codex"],
    outcome: "created",
    sourceId: null,
    added: 2,
  });
  expect(await workspace.listSources()).toEqual([]);
});

test("a preview sent as JSON leaves out the conversation and grant IDs", async () => {
  const workspace = await database.createWorkspace();
  const { grant } = await workspace.grantAccess("codex");

  const sent = JSON.stringify(await workspace.preview(conversation));

  expect(sent).not.toContain(request.text);
  expect(sent).not.toContain(grant.id);
});

test("a preview tells additions, repeats and conflicts apart", async () => {
  const workspace = await database.createWorkspace();
  const { source } = await workspace.importSession(conversation);
  const edited = session({ ...request, text: "Edited" }, answer);

  const sourceId = source.id;
  expect(await workspace.preview(continued)).toMatchObject({
    outcome: "appended",
    sourceId,
    added: 1,
  });
  expect(await workspace.preview(conversation)).toMatchObject({
    outcome: "duplicate",
    sourceId,
    added: 0,
  });
  expect(await workspace.preview(edited)).toMatchObject({
    outcome: "conflict",
    sourceId,
    added: 0,
  });
});

test("confirming saves what was previewed, even if the input changes later", async () => {
  const workspace = await database.createWorkspace();
  const changing = { ...request, text: "Previewed" };
  const preview = await workspace.preview(session(changing, answer));
  changing.text = "Changed after preview";

  const { source } = await workspace.confirm(preview);

  expect(await workspace.readRecord(source.id + ".R1")).toMatchObject({ text: "Previewed" });
});

test("a preview stays valid while an agent uses its access", async () => {
  const workspace = await database.createWorkspace();
  const { grant } = await workspace.grantAccess("codex");
  const preview = await workspace.preview(conversation);

  await database.run(recordAccess(grant.id));

  expect(await workspace.confirm(preview)).toMatchObject({ outcome: "created", added: 2 });
});

test("a preview is valid again once its project is linked back to the same Workspace", async () => {
  const workspace = await database.createWorkspace();
  const other = await database.createWorkspace();
  const projectKey = randomUUID();
  await workspace.linkProject(projectKey);
  const preview = await workspace.preview(conversation, {
    selection: { type: "project", projectKey },
  });

  await other.linkProject(projectKey);
  await expect(workspace.confirm(preview)).rejects.toMatch(outdated);
  await workspace.linkProject(projectKey);

  const { source } = await workspace.confirm(preview);
  expect(await workspace.listSources()).toEqual([source]);
  expect(await other.listSources()).toEqual([]);
});

test("granting access invalidates a preview", async () => {
  const workspace = await database.createWorkspace();
  const preview = await workspace.preview(conversation);

  await workspace.grantAccess("codex");

  await expect(workspace.confirm(preview)).rejects.toMatch(outdated);
  expect(await workspace.listSources()).toEqual([]);
});

test("replacing a grant invalidates a preview, even for the same client", async () => {
  const workspace = await database.createWorkspace();
  await workspace.grantAccess("codex");
  const preview = await workspace.preview(conversation);

  await workspace.revokeAccess("codex");
  await workspace.grantAccess("codex");

  await expect(workspace.confirm(preview)).rejects.toMatch(outdated);
  expect(await workspace.listSources()).toEqual([]);
});

test("saving the session elsewhere invalidates a preview of a first import", async () => {
  const workspace = await database.createWorkspace();
  const preview = await workspace.preview(conversation);

  await workspace.importSession(conversation);

  await expect(workspace.confirm(preview)).rejects.toMatch(outdated);
});

test("replacing a Source invalidates a preview that would add to it", async () => {
  const workspace = await database.createWorkspace();
  const { source } = await workspace.importSession(conversation);
  const preview = await workspace.preview(continued);

  await workspace.remove(source);
  const { source: replacement } = await workspace.importSession(conversation);

  await expect(workspace.confirm(preview)).rejects.toMatch(outdated);
  expect(await workspace.listSources()).toEqual([replacement]);
});

test("confirming twice at once saves the additions once", async () => {
  const workspace = await database.createWorkspace();
  const { source } = await workspace.importSession(conversation);
  const preview = await workspace.preview(continued);

  const confirm = () =>
    workspace.confirm(preview).then(
      ({ outcome }) => outcome,
      (error: unknown) => error,
    );

  const results = await Promise.all([confirm(), confirm()]);

  expect(results).toContain("appended");
  expect(results).toContainEqual(expect.stringMatching(outdated));
  expect(await workspace.listSources()).toEqual([{ ...source, recordCount: 3 }]);
});

test("removing a Source doesn't revive previews from before it was saved", async () => {
  const workspace = await database.createWorkspace();
  const early = await workspace.preview(conversation);
  const { source } = await workspace.confirm(await workspace.preview(conversation));

  await workspace.remove(source);

  await expect(workspace.confirm(early)).rejects.toMatch(outdated);
  expect(await workspace.listSources()).toEqual([]);
});

test("removal invalidates previews however the Workspace ID is written", async () => {
  const workspace = await database.createWorkspace();
  const preview = await workspace.preview(conversation);
  const { source } = await workspace.confirm(preview);
  const capitals = developer.authorize("sources.remove", workspace.id.toUpperCase());

  await database.run(
    removeSource(capitals, source.id, {
      selection: { type: "name", name: workspace.name },
      recordCount: 2,
    }),
  );

  await expect(workspace.confirm(preview)).rejects.toMatch(outdated);
});

test("removal leaves previews of other sessions and Workspaces valid", async () => {
  const workspace = await database.createWorkspace();
  const other = await database.createWorkspace();
  const anotherSession = await workspace.preview({ ...conversation, externalId: randomUUID() });
  const anotherWorkspace = await other.preview(conversation);
  const { source } = await workspace.importSession(conversation);

  await workspace.remove(source);

  expect(await workspace.confirm(anotherSession)).toMatchObject({ outcome: "created" });
  expect(await other.confirm(anotherWorkspace)).toMatchObject({ outcome: "created" });
});

test("a removed session can be previewed and saved again", async () => {
  const workspace = await database.createWorkspace();
  const { source: removed } = await workspace.importSession(conversation);
  await workspace.remove(removed);

  const { outcome, source } = await workspace.confirm(await workspace.preview(conversation));

  expect(outcome).toBe("created");
  expect(source.id).not.toBe(removed.id);
});

test("an import that fails leaves earlier previews valid", async () => {
  const workspace = await database.createWorkspace();
  const preview = await workspace.preview(conversation);
  const failing = Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql.withTransaction(
      Effect.andThen(importSource(workspace.id, conversation), Effect.fail("aborted")),
    );
  });

  await expect(database.run(failing)).rejects.toBe("aborted");

  expect(await workspace.confirm(preview)).toMatchObject({ outcome: "created" });
});

test("permission to import into one Workspace doesn't reach another", async () => {
  const workspace = await database.createWorkspace();
  const other = await database.createWorkspace();
  const preview = await workspace.preview(conversation);

  await expect(
    other.preview(conversation, { selection: { type: "name", name: workspace.name } }),
  ).rejects.toMatch(outdated);
  await expect(other.confirm(preview)).rejects.toMatch(outdated);

  expect(await workspace.listSources()).toEqual([]);
  expect(await other.listSources()).toEqual([]);
});

const masked = {
  ...request,
  text: "Contact [REDACTED]",
  redactions: [{ category: "email", reason: "Email address" }],
} as const;
const maskedForAnotherReason = {
  ...masked,
  redactions: [{ category: "email", reason: "Updated reason" }],
} as const;

test("a new reason for the same redaction isn't a change", async () => {
  const workspace = await database.createWorkspace();
  await workspace.importSession(session(masked, answer));

  const { outcome } = await workspace.preview(session(maskedForAnotherReason, answer));

  expect(outcome).toBe("duplicate");
});

test("a continued session keeps the redaction reasons it was saved with", async () => {
  const workspace = await database.createWorkspace();
  const { source } = await workspace.importSession(session(masked, answer));
  const preview = await workspace.preview(session(maskedForAnotherReason, answer, followUp));

  await workspace.confirm(preview);

  expect(await workspace.readRecord(source.id + ".R1")).toMatchObject(masked);
});
