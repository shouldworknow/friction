import { mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { SourceImport } from "@friction/sources/core";
import type { WorkspaceSelection } from "@friction/workspaces";
import { removeSource } from "@friction/sources";
import { developer, grantAccess, recordAccess, revokeAccess } from "@friction/access/testing";
import { createWorkspace, linkWorkspace } from "../testing/workspaces.ts";
import {
  confirmSource,
  importSource,
  listSources,
  previewSource,
  readSource,
  readRecord,
} from "@friction/sources/testing";
import { Effect } from "effect";
import { SqlClient } from "effect/sql";
import { expect, test } from "vite-plus/test";
import { run } from "../testing/database.ts";

function authorizeImport(id: string) {
  return developer.authorize("ingestion.importCodex", id);
}

function previewWithoutCredentials(
  id: string,
  selection: WorkspaceSelection,
  source: SourceImport,
) {
  return previewSource(authorizeImport(id), selection, source, async () => false);
}

const request = { kind: "request", turn: 1, line: 3, text: "Plan the cycle" } as const;
const answer = {
  kind: "agent",
  turn: 1,
  line: 6,
  text: "Here's the plan.",
  phase: "final",
} as const;
const versions = { importerVersion: "1", redactionVersion: "2" };
const session = {
  type: "codex",
  externalId: "0ea2a176-c725-43fc-9d79-eab51264b182",
  ...versions,
  records: [request, answer],
} as const;

test("preview reports access and additions without saving, and a read preserves consent", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-preview-"));
  await run(
    data.path,
    Effect.gen(function* () {
      const workspace = yield* createWorkspace("Demo");
      const { grant } = yield* grantAccess(workspace.id, "codex", "token");
      const firstRequest = { ...request, text: "Previewed" };
      const preview = yield* previewWithoutCredentials(
        workspace.id,
        { name: workspace.name },
        {
          ...session,
          records: [firstRequest, answer],
        },
      );
      expect(preview).toMatchObject({
        workspace,
        clients: ["codex"],
        outcome: "created",
        sourceId: null,
        added: 2,
      });
      expect(JSON.stringify(preview)).not.toContain(grant.id);
      expect(JSON.stringify(preview)).not.toContain(firstRequest.text);
      expect(yield* listSources(workspace.id)).toEqual([]);
      firstRequest.text = "Changed after preview";
      yield* recordAccess(grant.id);
      const saved = yield* confirmSource(authorizeImport(workspace.id), preview);
      expect(saved).toMatchObject({ outcome: "created", added: 2 });
      expect(yield* listSources(workspace.id)).toEqual([saved.source]);
      expect(yield* readRecord(workspace.id, saved.source.id + ".R1")).toMatchObject({
        text: "Previewed",
      });
    }),
  );
}, 20000);

test("returning to the reviewed Workspace preserves consent when grants and history still match", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-relink-"));
  await run(
    data.path,
    Effect.gen(function* () {
      const a = yield* createWorkspace("A");
      const b = yield* createWorkspace("B");
      const projectKey = "project";
      yield* linkWorkspace(projectKey, a.name);
      yield* grantAccess(a.id, "codex", "original");
      const preview = yield* previewWithoutCredentials(a.id, { projectKey }, session);
      yield* linkWorkspace(projectKey, b.name);
      yield* linkWorkspace(projectKey, a.name);
      const saved = yield* confirmSource(authorizeImport(a.id), preview);
      expect(yield* listSources(a.id)).toEqual([saved.source]);
      expect(yield* listSources(b.id)).toEqual([]);
    }),
  );
}, 20000);

test("a different destination or replacement grant invalidates a preview, even for the same client", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-consent-"));
  await run(
    data.path,
    Effect.gen(function* () {
      const a = yield* createWorkspace("A");
      const b = yield* createWorkspace("B");
      const projectKey = "project";
      yield* linkWorkspace(projectKey, a.name);
      const linked = yield* previewWithoutCredentials(a.id, { projectKey }, session);
      const explicit = yield* previewWithoutCredentials(a.id, { name: a.name }, session);
      yield* linkWorkspace(projectKey, b.name);
      expect(yield* Effect.flip(confirmSource(authorizeImport(a.id), linked))).toMatch(/preview/i);
      yield* grantAccess(a.id, "codex", "before");
      expect(yield* Effect.flip(confirmSource(authorizeImport(a.id), explicit))).toMatch(
        /preview/i,
      );
      const granted = yield* previewWithoutCredentials(a.id, { name: a.name }, session);
      yield* revokeAccess(a.id, "codex");
      yield* grantAccess(a.id, "codex", "after");
      expect(yield* Effect.flip(confirmSource(authorizeImport(a.id), granted))).toMatch(/preview/i);
      expect(yield* listSources(a.id)).toEqual([]);
      expect(yield* listSources(b.id)).toEqual([]);
    }),
  );
}, 20000);

test("confirmation requires the previewed Source identity and history, including concurrent appends", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-recheck-"));
  await run(
    data.path,
    Effect.gen(function* () {
      const workspace = yield* createWorkspace("Demo");
      const selection = { name: workspace.name };
      const initial = yield* previewWithoutCredentials(workspace.id, selection, session);
      const { source } = yield* importSource(workspace.id, session);
      expect(yield* Effect.flip(confirmSource(authorizeImport(workspace.id), initial))).toMatch(
        /preview/i,
      );
      const more = { ...request, turn: 2, line: 9, text: "Adjust capacity" };
      const resumed = { ...session, records: [...session.records, more] } as const;
      const append = yield* previewWithoutCredentials(workspace.id, selection, resumed);
      expect(append).toMatchObject({ outcome: "appended", sourceId: source.id, added: 1 });
      yield* removeSource(developer.authorize("sources.remove", workspace.id), source.id, {
        selection,
        recordCount: 2,
      });
      const replacement = yield* importSource(workspace.id, session);
      expect(yield* Effect.flip(confirmSource(authorizeImport(workspace.id), append))).toMatch(
        /preview/i,
      );
      expect(yield* listSources(workspace.id)).toEqual([replacement.source]);

      const next = yield* previewWithoutCredentials(workspace.id, selection, resumed);
      const confirm = confirmSource(authorizeImport(workspace.id), next).pipe(
        Effect.match({ onSuccess: (result) => result.outcome, onFailure: (error) => error }),
      );
      const results = yield* Effect.all([confirm, confirm], { concurrency: 2 });
      expect(results).toContain("appended");
      expect(results).toContainEqual(expect.stringMatching(/preview/i));
      expect(yield* previewWithoutCredentials(workspace.id, selection, resumed)).toMatchObject({
        outcome: "duplicate",
        added: 0,
      });
      expect(yield* previewWithoutCredentials(workspace.id, selection, session)).toMatchObject({
        outcome: "conflict",
        added: 0,
      });
      expect(yield* listSources(workspace.id)).toEqual([{ ...replacement.source, recordCount: 3 }]);
    }),
  );
}, 20000);

test("a conversation without tools survives restart with stable positions and provenance", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-sources-"));
  const { workspaceId, id } = await run(
    data.path,
    Effect.gen(function* () {
      const workspace = yield* createWorkspace("Harbor");
      const result = yield* importSource(workspace.id, session);
      expect(result).toMatchObject({ outcome: "created", added: 2 });
      expect(result.source.id).toMatch(/^src_/);
      return { workspaceId: workspace.id, id: result.source.id };
    }),
  );
  const summary = { id, type: "codex", externalId: session.externalId, recordCount: 2 };
  await run(
    data.path,
    Effect.gen(function* () {
      expect(yield* listSources(workspaceId)).toEqual([summary]);
      expect(yield* readSource(workspaceId, id)).toEqual({
        ...summary,
        records: [
          { ...request, ...versions, position: 1, ref: id + ".R1" },
          { ...answer, ...versions, position: 2, ref: id + ".R2" },
        ],
      });
    }),
  );
}, 20000);

test("legacy acknowledgement reasons remain readable and reimport reports newly masked Evidence", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-reasons-"));
  await run(
    data.path,
    Effect.gen(function* () {
      const { id, name } = yield* createWorkspace("Demo");
      const reviewed = {
        ...request,
        text: "Contact [REDACTED] regarding example-value",
        redactions: [{ category: "email", reason: "Email address" }],
        acknowledgedWarnings: [{ reason: "Possible credential in context" }],
      } as const;
      const preview = yield* previewWithoutCredentials(
        id,
        { name },
        { ...session, records: [reviewed, answer] },
      );
      const { source } = yield* confirmSource(authorizeImport(id), preview);
      const masked = {
        ...request,
        text: "Contact [REDACTED] regarding [REDACTED]",
        redactions: [{ category: "credential", reason: "Possible credential in context" }],
      } as const;
      const conflict = yield* previewSource(
        authorizeImport(id),
        { name },
        {
          ...session,
          redactionVersion: "9",
          records: [masked, answer],
        },
        async (text) => text.includes("example-value"),
      );
      expect(conflict).toMatchObject({ outcome: "conflict", disclosureRefs: [source.id + ".R1"] });
      expect(JSON.stringify(conflict)).not.toContain("example-value");
      const revised = {
        ...reviewed,
        redactions: [{ category: "email", reason: "Updated reason" }],
        acknowledgedWarnings: [],
      } as const;
      const latest = { ...session, records: [revised, answer] } as const;
      expect((yield* previewWithoutCredentials(id, { name }, latest)).outcome).toBe("duplicate");
      const append = yield* previewWithoutCredentials(
        id,
        { name },
        { ...session, records: [revised, answer, { ...request, turn: 2, line: 9 }] },
      );
      expect(yield* confirmSource(authorizeImport(id), append)).toMatchObject({
        outcome: "appended",
        added: 1,
      });
      expect(yield* readRecord(id, source.id + ".R1")).toMatchObject(reviewed);
    }),
  );
}, 20000);

test("reimport compares redacted history and only appends new Records with their own versions", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-append-"));
  await run(
    data.path,
    Effect.gen(function* () {
      const { id } = yield* createWorkspace("Harbor");
      const original = yield* importSource(id, session);
      const next = { ...session, importerVersion: "3", redactionVersion: "4" };
      expect(yield* importSource(id, next)).toEqual({
        outcome: "duplicate",
        source: original.source,
        added: 0,
      });
      const more = { ...request, turn: 2, line: 9, text: "Adjust capacity" };
      const resumed = { ...next, records: [...next.records, more] } as const;
      const appended = yield* importSource(id, resumed);
      expect(appended).toEqual({
        outcome: "appended",
        source: { ...original.source, recordCount: 3 },
        added: 1,
      });
      for (const changed of [
        session,
        {
          ...resumed,
          records: [
            { ...request, text: "[REDACTED]" },
            answer,
            more,
            { ...answer, turn: 2, line: 10 },
          ],
        } as const,
      ]) {
        expect(yield* importSource(id, changed)).toEqual({
          outcome: "conflict",
          source: appended.source,
          added: 0,
        });
      }
      const key = original.source.id;
      expect((yield* readSource(id, key))?.records).toEqual([
        { ...request, ...versions, position: 1, ref: key + ".R1" },
        { ...answer, ...versions, position: 2, ref: key + ".R2" },
        { ...more, importerVersion: "3", redactionVersion: "4", position: 3, ref: key + ".R3" },
      ]);
    }),
  );
}, 20000);

const action = {
  kind: "action",
  turn: 1,
  line: 4,
  server: "harbor",
  tool: "find",
  payloadJson: '{"id":9007199254740993}',
} as const;
const reply = {
  kind: "feedback",
  turn: 1,
  line: 4,
  actionPosition: 2,
  status: "completed",
  payloadJson:
    '{"content":[{"type":"text","text":"Warning"}],"structuredContent":{"id":9007199254740993}}',
  originalBytes: 104,
} as const;

test("preview checks unchanged Records for prior disclosure without repeating the check on confirmation", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-duplicate-"));
  await run(
    data.path,
    Effect.gen(function* () {
      const { id, name } = yield* createWorkspace("Demo");
      const saved = { ...session, records: [request, action, reply, answer] } as const;
      const { source } = yield* importSource(id, saved);
      for (const [value, position] of [
        [request.text, 1],
        [action.server, 2],
        [action.tool, 2],
        [action.payloadJson, 2],
        [reply.payloadJson, 3],
        [answer.text, 4],
      ] as const) {
        let checked = 0;
        const preview = yield* previewSource(
          authorizeImport(id),
          { name },
          saved,
          async (text, feedback) => {
            checked++;
            expect(feedback).toBe(text === reply.payloadJson);
            return text === value;
          },
        );
        expect(preview).toMatchObject({
          outcome: "duplicate",
          disclosureRefs: [source.id + ".R" + position],
        });
        const before = checked;
        const result = yield* confirmSource(authorizeImport(id), preview);
        expect(result.outcome).toBe("duplicate");
        expect(checked).toBe(before);
      }
    }),
  );
}, 20000);

test("a paused disclosure check allows revocation and previews the remaining grants", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-disclosure-"));
  await run(
    data.path,
    Effect.gen(function* () {
      const { id, name } = yield* createWorkspace("Demo");
      yield* grantAccess(id, "codex", "token");
      yield* grantAccess(id, "other", "other-token");
      yield* importSource(id, session);
      const scanning = Promise.withResolvers<void>();
      const resume = Promise.withResolvers<void>();
      const preview = previewSource(authorizeImport(id), { name }, session, async () => {
        scanning.resolve();
        await resume.promise;
        return false;
      });
      const sql = yield* SqlClient.SqlClient;
      const revoke = Effect.gen(function* () {
        yield* Effect.promise(() => scanning.promise);
        yield* sql.withTransaction(
          Effect.gen(function* () {
            yield* sql`SET LOCAL lock_timeout = '1s'`;
            yield* revokeAccess(id, "codex");
          }),
        );
        resume.resolve();
      });
      const [review] = yield* Effect.all([preview, revoke], { concurrency: 2 });
      expect(review.clients).toEqual(["other"]);
      expect((yield* confirmSource(authorizeImport(id), review)).outcome).toBe("duplicate");
    }),
  );
}, 20_000);

test("preview requires a credential check and fails privately if it cannot complete", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-disclosure-"));
  await run(
    data.path,
    Effect.gen(function* () {
      const { id, name } = yield* createWorkspace("Demo");
      const permission = authorizeImport(id);
      const { source } = yield* importSource(id, session);
      const failed = previewSource(permission, { name }, session, async (text) => {
        throw new Error(text);
      });
      expect(yield* Effect.flip(failed)).toBe("Cannot check saved Records for prior disclosure.");
      // @ts-expect-error A preview must always supply the session credential check.
      const missing = previewSource(permission, { name }, session);
      expect(yield* Effect.flip(missing)).toBe("Cannot check saved Records for prior disclosure.");
      expect(yield* listSources(id)).toEqual([source]);
    }),
  );
}, 20000);

test("a conflicting preview cites saved credential copies independently of mask positions", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-disclosure-"));
  await run(
    data.path,
    Effect.gen(function* () {
      const { id, name } = yield* createWorkspace("Demo");
      const first = { ...request, text: "Earlier [REDACTED] and test-sentinel" };
      const feedback = { ...reply, payloadJson: '{"result":"feedback-sentinel"}' };
      const old = { ...session, records: [first, action, feedback, answer] } as const;
      const { source } = yield* importSource(id, old);
      const redactions = [{ category: "credential", reason: "Credential in context" }] as const;
      const reviewed = {
        ...session,
        redactionVersion: "3",
        records: [
          { ...first, text: "Earlier [REDACTED] and [REDACTED]", redactions },
          {
            ...action,
            tool: "[REDACTED]",
            redactions: [{ category: "email", reason: "Email address" }],
          },
          { ...feedback, payloadJson: '{"result":"[REDACTED]"}', redactions },
          { ...answer, text: "Edited" },
          { ...request, turn: 2, line: 9, text: "token=[REDACTED]", redactions },
        ],
      } as const;
      const check = (input: SourceImport, ...credentials: string[]) =>
        previewSource(authorizeImport(id), { name }, input, async (text) =>
          credentials.some((value) => text.includes(value)),
        );
      const preview = yield* check(reviewed, "test-sentinel", "feedback-sentinel");
      expect(preview).toMatchObject({
        outcome: "conflict",
        added: 0,
        disclosureRefs: [source.id + ".R1", source.id + ".R3"],
      });
      expect(JSON.stringify(preview)).not.toMatch(/test-sentinel|feedback-sentinel/);
      expect((yield* confirmSource(authorizeImport(id), preview)).outcome).toBe("conflict");
      expect((yield* readSource(id, source.id))?.records).toMatchObject(old.records);
      const edit = (text: string, credential: string) =>
        check({ ...session, records: [{ ...request, text, redactions }] }, credential);
      const unrelated = yield* edit("Edited [REDACTED] and test-sentinel", "unrelated");
      expect(unrelated).toMatchObject({ outcome: "conflict", disclosureRefs: [] });
      const moved = yield* edit("Earlier Bearer and [REDACTED]", "test-sentinel");
      expect(moved).toMatchObject({ outcome: "conflict", disclosureRefs: [source.id + ".R1"] });

      const omittedFeedback = {
        ...feedback,
        payloadJson: '{"result":"[OMITTED]"}',
        redactions: [...redactions, { category: "omission", reason: "Incomplete inspection" }],
      } as const;
      const omitted = yield* check(
        { ...session, records: [first, action, omittedFeedback, answer] },
        "feedback-sentinel",
      );
      expect(omitted).toMatchObject({ outcome: "conflict", disclosureRefs: [source.id + ".R3"] });
    }),
  );
}, 20000);

test("overlapping Actions retain their own Feedback, precise numbers, and visible omissions", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-linked-"));
  await run(
    data.path,
    Effect.gen(function* () {
      const { id } = yield* createWorkspace("Demo");
      const second = { ...action, line: 5, tool: "capacity", timestamp: "2026-02-01T10:00:00Z" };
      const failure = {
        ...reply,
        line: 5,
        actionPosition: 3,
        status: "failed",
        payloadJson: '{"error":"denied"}',
      } as const;
      const gap = { kind: "omission", line: 8, turn: 2, reason: "interrupted" } as const;
      const short = {
        ...request,
        turn: 3,
        line: 10,
        text: "part",
        truncated: true,
        originalBytes: 25000000,
      } as const;
      const conversation = {
        ...session,
        records: [request, action, second, failure, reply, answer, gap, short],
      } as const;
      const { source } = yield* importSource(id, conversation);
      const saved = yield* readSource(id, source.id);
      expect(saved?.records).toMatchObject(conversation.records);
      const changed = { ...action, payloadJson: '{"id":9007199254740992}' };
      const earlier = {
        ...conversation,
        records: [request, changed, second, failure, reply, answer, gap, short],
      } as const;
      expect((yield* importSource(id, earlier)).outcome).toBe("conflict");
    }),
  );
}, 20000);

test("each Workspace owns its copy and removal permanently retires the old citations", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-remove-"));
  await run(
    data.path,
    Effect.gen(function* () {
      const a = yield* createWorkspace("A");
      const b = yield* createWorkspace("B");
      const first = yield* importSource(a.id, session);
      const old = first.source.id;
      const ref = old + ".R1";
      expect(yield* listSources(b.id)).toEqual([]);
      const second = yield* importSource(b.id, session);
      expect(second.source.id).not.toBe(old);
      expect(yield* readRecord(a.id, ref)).toEqual({
        ...request,
        position: 1,
        ref,
        sourceId: old,
        ...versions,
      });
      expect(yield* readRecord(b.id, ref)).toBeUndefined();
      expect(yield* readSource(b.id, old)).toBeUndefined();
      const remove = (id: string, name: string) =>
        removeSource(developer.authorize("sources.remove", id), old, {
          selection: { name },
          recordCount: 2,
        });
      expect(yield* Effect.flip(remove(a.id, b.name))).toMatch(/changed/);
      expect(yield* remove(b.id, b.name)).toBe(false);
      for (const invalid of [
        old + ".R01",
        old + ".R0",
        old + ".R3",
        ref + "suffix",
        old + ".R99999999999999999999999",
        "bad",
      ]) {
        expect(yield* readRecord(a.id, invalid)).toBeUndefined();
      }
      expect(yield* remove(a.id, " " + a.name + " ")).toBe(true);
      expect(yield* remove(a.id, " " + a.name + " ")).toBe(false);
      expect(yield* listSources(a.id)).toEqual([]);
      const replacement = yield* importSource(a.id, {
        ...session,
        records: [{ ...request, text: "Edited" }, answer],
      });
      expect(replacement.source.id).not.toBe(old);
      expect(yield* readRecord(a.id, ref)).toBeUndefined();
      expect(yield* readRecord(b.id, second.source.id + ".R1")).toMatchObject({
        text: request.text,
      });
    }),
  );
}, 20000);

test("invalid histories never create a Source or expose rejected content", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-invalid-"));
  await run(
    data.path,
    Effect.gen(function* () {
      const { id } = yield* createWorkspace("Demo");
      const invalid = [
        [request, reply],
        [{ ...request, text: "private-context\0" }],
        [{ ...request, text: "private-context\ud800" }],
        [request, { kind: "omission", turn: 1, line: 5, reason: "interrupted" }, answer],
        [request, { kind: "omission", turn: 2, line: 7, reason: "interrupted" }],
        [request, action, reply, reply],
        [request, action, { ...reply, turn: 2 }],
        [request, action],
        [request, { ...answer, turn: 2 }, request],
        [{ ...request, truncated: true }],
        [request, { ...action, payloadJson: "private-invalid" }, reply],
        [request, { ...answer, private: "private-hidden" }],
      ] as const;
      for (const records of invalid) {
        expect(yield* Effect.flip(importSource(id, { ...session, records }))).toBe(
          "Invalid redacted Source.",
        );
      }
      expect(yield* listSources(id)).toEqual([]);
    }),
  );
}, 20000);

test("competing imports and appends serialize without replacing the winning history", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-concurrent-"));
  await run(
    data.path,
    Effect.gen(function* () {
      const { id } = yield* createWorkspace("Demo");
      const pair = yield* Effect.all(
        [
          importSource(id, session),
          importSource(id, { ...session, externalId: session.externalId.toUpperCase() }),
        ],
        { concurrency: 2 },
      );
      expect(pair.map((r) => r.outcome).toSorted()).toEqual(["created", "duplicate"]);
      expect(pair[0].source.id).toBe(pair[1].source.id);
      const resume = (text: string) =>
        importSource(id, {
          ...session,
          records: [...session.records, { ...request, turn: 2, line: 8, text }],
        });
      const additions = yield* Effect.all([resume("One"), resume("Two")], { concurrency: 2 });
      expect(additions.map((r) => r.outcome).toSorted()).toEqual(["appended", "conflict"]);
      const winner = ["One", "Two"][additions.findIndex((r) => r.outcome === "appended")];
      const saved = yield* readSource(id, pair[0].source.id);
      expect(saved?.records).toHaveLength(3);
      expect(saved?.records[2]).toMatchObject({ text: winner });
    }),
  );
}, 20000);

test("a failed late batch rolls the entire append back and leaves earlier citations readable", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-batches-"));
  await run(
    data.path,
    Effect.gen(function* () {
      const { id } = yield* createWorkspace("Demo");
      const { source } = yield* importSource(id, session);
      const more = Array.from({ length: 300 }, (_, i) => ({
        ...request,
        line: 7 + i,
        turn: 2 + i,
      }));
      const oversized = { ...request, line: 308, turn: 400, text: "🚆".repeat(4 * 1024 * 1024) };
      const tooLarge = yield* Effect.flip(
        importSource(id, { ...session, records: [...session.records, ...more, oversized] }),
      );
      expect(tooLarge).toBe("A Record is too large to read back safely.");
      expect(yield* listSources(id)).toEqual([source]);
      expect(yield* readRecord(id, source.id + ".R1")).toMatchObject(request);
      const resumed = { ...session, records: [...session.records, ...more] } as const;
      expect((yield* importSource(id, resumed)).added).toBe(300);
      expect((yield* importSource(id, resumed)).outcome).toBe("duplicate");
      const changed = {
        ...session,
        records: [
          ...session.records,
          ...more.slice(0, -1),
          { ...request, turn: 301, line: 306, text: "different" },
        ],
      } as const;
      expect((yield* importSource(id, changed)).outcome).toBe("conflict");
    }),
  );
}, 20000);

test("removing a competing first import cannot revive an earlier confirmation", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-removed-"));
  await run(
    data.path,
    Effect.gen(function* () {
      const { id, name } = yield* createWorkspace("Demo");
      const selection = { name };
      const a = yield* previewWithoutCredentials(id, selection, session);
      const b = yield* previewWithoutCredentials(id, selection, session);
      const other = yield* previewWithoutCredentials(id, selection, {
        ...session,
        externalId: "22a064e5-ad44-48f4-9c2a-0326371bb7fe",
      });
      const isolated = yield* createWorkspace("Separate");
      const separate = yield* previewWithoutCredentials(
        isolated.id,
        { name: isolated.name },
        session,
      );

      const client = yield* SqlClient.SqlClient;
      const aborted = client.withTransaction(
        importSource(id, session).pipe(Effect.andThen(Effect.fail("abort"))),
      );
      expect(yield* Effect.flip(aborted)).toBe("abort");
      const saved = yield* confirmSource(authorizeImport(id), b);
      expect(
        yield* removeSource(
          developer.authorize("sources.remove", id.toUpperCase()),
          saved.source.id,
          { selection, recordCount: 2 },
        ),
      ).toBe(true);
      expect(yield* Effect.flip(confirmSource(authorizeImport(id), a))).toMatch(/preview/i);
      expect(yield* listSources(id)).toEqual([]);

      expect((yield* confirmSource(authorizeImport(id), other)).outcome).toBe("created");
      expect((yield* confirmSource(authorizeImport(isolated.id), separate)).outcome).toBe(
        "created",
      );
      const fresh = yield* previewWithoutCredentials(id, selection, session);
      const replacement = yield* confirmSource(authorizeImport(id), fresh);
      expect(replacement.source.id).not.toBe(saved.source.id);
      yield* removeSource(developer.authorize("sources.remove", id), replacement.source.id, {
        selection,
        recordCount: 2,
      });
      expect(yield* Effect.flip(confirmSource(authorizeImport(id), fresh))).toMatch(/preview/i);
    }),
  );
}, 20000);

test("the Sources transaction rejects a different import destination and unrelated removal permission", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-import-scope-"));
  await run(
    data.path,
    Effect.gen(function* () {
      const { name, id } = yield* createWorkspace("A");
      const other = yield* createWorkspace("B");
      const wrong = authorizeImport(other.id);
      expect(
        yield* Effect.flip(previewSource(wrong, { name }, session, async () => false)),
      ).toMatch(/preview/i);
      const preview = yield* previewWithoutCredentials(id, { name }, session);
      expect(yield* Effect.flip(confirmSource(wrong, preview))).toMatch(/preview/i);
      expect(yield* listSources(id)).toEqual([]);
      const { source } = yield* confirmSource(authorizeImport(id), preview);
      const read = developer.authorize("sources.read", id);
      const expected = { selection: { name }, recordCount: 2 };
      // @ts-expect-error Reading a Source does not authorize removal.
      const remove = removeSource(read, source.id, expected);
      expect(yield* Effect.flip(remove)).toMatch(/authorization/i);
      expect(yield* listSources(id)).toEqual([source]);
    }),
  );
}, 20000);
