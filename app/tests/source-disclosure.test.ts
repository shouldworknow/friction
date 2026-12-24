import { developer, revokeAccess } from "@friction/access/testing";
import { previewSource } from "@friction/sources/testing";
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
} from "../testing/sources.ts";

let database: Awaited<ReturnType<typeof openDatabase>>;

beforeAll(async () => {
  database = await openDatabase();

  return () => database[Symbol.asyncDispose]();
}, 30_000);

const conversation = session(request, lookup, lookupResult, answer);
const cannotCheck = "Cannot check saved Records for prior disclosure.";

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

test("the check knows which text is Feedback", async () => {
  const workspace = await database.createWorkspace();
  await workspace.importSession(conversation);
  const checked = new Map<string, boolean>();

  await workspace.preview(conversation, {
    matches: async (text, isFeedback) => {
      checked.set(text, isFeedback);
      return false;
    },
  });

  expect(checked.get(lookupResult.payloadJson)).toBe(true);
  expect(checked.get(lookup.payloadJson)).toBe(false);
  expect(checked.get(answer.text)).toBe(false);
});

test("confirming doesn't check for credentials again", async () => {
  const workspace = await database.createWorkspace();
  await workspace.importSession(conversation);
  let checks = 0;
  const preview = await workspace.preview(conversation, {
    matches: async () => {
      checks++;
      return false;
    },
  });
  const checksInPreview = checks;

  await workspace.confirm(preview);

  expect(checksInPreview).toBeGreaterThan(0);
  expect(checks).toBe(checksInPreview);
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

test("confirming a conflict leaves the saved Records as they were", async () => {
  const workspace = await database.createWorkspace();
  const { source } = await workspace.importSession(exposed);
  const edited = session(
    { ...exposedRequest, text: "[REDACTED]" },
    lookup,
    exposedFeedback,
    answer,
  );

  const { outcome } = await workspace.confirm(await workspace.preview(edited));

  expect(outcome).toBe("conflict");
  expect(await workspace.readSource(source.id)).toMatchObject({ records: exposed.records });
});

test.for([
  {
    change: "the mask moved",
    changed: session({ ...exposedRequest, text: "Earlier Bearer and [REDACTED]", redactions }),
    credential: "request-sentinel",
    position: 1,
  },
  {
    change: "the Feedback is now left out",
    changed: session(
      exposedRequest,
      lookup,
      { ...exposedFeedback, payloadJson: '{"result":"[OMITTED]"}', redactions },
      answer,
    ),
    credential: "feedback-sentinel",
    position: 3,
  },
])("a saved credential is cited when $change", async (example) => {
  const workspace = await database.createWorkspace();
  const { source } = await workspace.importSession(exposed);
  const { changed, credential, position } = example;

  const preview = await workspace.preview(changed, { matches: finds(credential) });

  expect(preview).toMatchObject({
    outcome: "conflict",
    disclosureRefs: [`${source.id}.R${position}`],
  });
});

test("a conflict without a saved credential cites nothing", async () => {
  const workspace = await database.createWorkspace();
  await workspace.importSession(exposed);
  const edited = session({ ...exposedRequest, text: "Edited" });

  const preview = await workspace.preview(edited, { matches: finds("another-credential") });

  expect(preview).toMatchObject({ outcome: "conflict", disclosureRefs: [] });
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
  await database
    .run(
      Effect.gen(function* () {
        const sql = yield* SqlClient.SqlClient;
        yield* sql.withTransaction(
          Effect.andThen(sql`SET LOCAL lock_timeout = '1s'`, revokeAccess(workspace.id, "codex")),
        );
      }),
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

  await expect(preview).rejects.toBe(cannotCheck);
});

test("a preview can't skip the check", async () => {
  const workspace = await database.createWorkspace();
  const permission = developer.authorize("ingestion.importCodex", workspace.id);

  // @ts-expect-error A preview must always supply the session credential check.
  const unchecked = previewSource(permission, { type: "name", name: workspace.name }, conversation);

  await expect(database.run(unchecked)).rejects.toBe(cannotCheck);
});
