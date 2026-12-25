import { developer, inWorkspace, revokeAccess, withoutPermission } from "@friction/access/testing";
import { previewSource } from "@friction/sources/testing";
import { inspect } from "node:util";
import { Effect } from "effect";
import { SqlClient } from "effect/sql";
import { beforeAll, expect, test } from "vite-plus/test";
import {
  answer,
  lookup,
  lookupResult,
  openDatabase,
  request,
  session,
} from "../../testing/sources.ts";

let database: Awaited<ReturnType<typeof openDatabase>>;

beforeAll(async () => {
  database = await openDatabase();

  return () => database[Symbol.asyncDispose]();
}, 30_000);

const conversation = session(request, lookup, lookupResult, answer);

const finds =
  (...credentials: string[]) =>
  async (text: string) =>
    credentials.some((credential) => text.includes(credential));

test.for([
  { field: "a request", text: request.text, position: 1 },
  { field: "an Action's server", text: lookup.server, position: 2 },
  { field: "an Action's tool", text: lookup.tool, position: 2 },
  { field: "an Action's payload", text: lookup.payloadJson, position: 2 },
  { field: "Feedback", text: lookupResult.payloadJson, position: 3 },
  { field: "an answer", text: answer.text, position: 4 },
])("a credential saved in $field is cited, even if nothing changed", async ({ text, position }) => {
  const workspace = await database.createWorkspace();
  const { source } = await workspace.importSession(conversation);

  const preview = await workspace.preview(conversation, {
    matches: async (checked) => checked === text,
  });

  expect(preview).toMatchObject({
    outcome: "duplicate",
    disclosureRefs: [`${source.id}.R${position}`],
  });
});

const exposedRequest = { ...request, text: "Earlier [REDACTED] and request-sentinel" };
const exposedFeedback = { ...lookupResult, payloadJson: '{"result":"feedback-sentinel"}' };
const exposed = session(exposedRequest, lookup, exposedFeedback, answer);
const redactions = [{ category: "credential", reason: "Credential in context" }] as const;

test("masking saved credentials is a conflict that cites them without quoting them", async () => {
  const workspace = await database.createWorkspace();
  const { source } = await workspace.importSession(exposed);
  const masked = session(
    { ...exposedRequest, text: "Earlier [REDACTED] and [REDACTED]", redactions },
    { ...lookup, tool: "[REDACTED]", redactions },
    { ...exposedFeedback, payloadJson: '{"result":"[REDACTED]"}', redactions },
    answer,
  );

  const preview = await workspace.preview(masked, {
    matches: finds("request-sentinel", "feedback-sentinel"),
  });

  expect(preview).toMatchObject({
    outcome: "conflict",
    added: 0,
    disclosureRefs: [`${source.id}.R1`, `${source.id}.R3`],
  });
  expect(JSON.stringify(preview)).not.toContain("sentinel");
});

test("access can be revoked while a preview is being checked", async () => {
  const workspace = await database.createWorkspace();
  await workspace.grantAccess("codex");
  await workspace.grantAccess("other");
  await workspace.importSession(conversation);
  const checking = Promise.withResolvers<void>();
  const revoked = Promise.withResolvers<void>();
  const previewing = workspace.preview(conversation, {
    matches: async () => {
      checking.resolve();
      await revoked.promise;
      return false;
    },
  });

  await checking.promise;
  const workspaceId = withoutPermission(workspace.id);
  await database
    .run(
      inWorkspace(
        workspaceId,
        Effect.gen(function* () {
          const sql = yield* SqlClient.SqlClient;
          yield* sql`SET LOCAL lock_timeout = '1s'`;
          yield* revokeAccess(workspaceId, "codex");
        }),
      ),
    )
    .finally(() => revoked.resolve());
  const preview = await previewing;

  expect(preview.clients).toEqual(["other"]);
  expect(await workspace.confirm(preview)).toMatchObject({ outcome: "duplicate" });
});

test("a preview fails without quoting saved text if the check fails", async () => {
  const workspace = await database.createWorkspace();
  await workspace.importSession(conversation);

  const preview = workspace.preview(conversation, {
    matches: async (text) => {
      throw new Error(text);
    },
  });

  const failure: unknown = await preview.catch((error: unknown) => error);
  expect(failure).toMatchObject({ _tag: "UncheckedDisclosure" });
  expect(inspect(failure)).not.toContain(request.text);
});

test("a preview can't skip the check", async () => {
  const workspace = await database.createWorkspace();
  const permission = developer.authorize("ingestion.importSession", workspace.id);

  // @ts-expect-error A preview must always supply the session credential check.
  const unchecked = previewSource(permission, { type: "name", name: workspace.name }, conversation);

  await expect(database.run(unchecked)).rejects.toMatchObject({ _tag: "UncheckedDisclosure" });
});
