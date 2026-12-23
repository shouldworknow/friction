import assert from "node:assert/strict";
import { mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  createAccess,
  findAccess,
  grantAccess,
  listAccess,
  recordAccess,
  revokeAccess,
} from "@friction/access/testing";
import { accessDenied, requireRead } from "@friction/access";
import { createWorkspace } from "../testing/workspaces.ts";
import { Effect } from "effect";
import { expect, test } from "vite-plus/test";
import { run } from "../testing/database.ts";

const first = "a".repeat(64);
const second = "b".repeat(64);

test("a grant survives restart and exposes only its metadata in its Workspace", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-access-"));
  const before = await run(
    data.path,
    Effect.gen(function* () {
      const workspace = yield* createWorkspace("harbor");
      const other = yield* createWorkspace("other");
      const { grant, created } = yield* grantAccess(workspace.id, "codex", first);
      expect(created).toBe(true);
      expect(grant.id).toMatch(/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/);
      expect(grant).toEqual({
        id: grant.id,
        workspaceId: workspace.id,
        client: "codex",
        grantedAt: new Date(grant.grantedAt).toISOString(),
        lastUsedAt: null,
      });
      return { grant, workspace, other };
    }),
  );
  await run(
    data.path,
    Effect.gen(function* () {
      const { grant, workspace, other } = before;
      expect(yield* findAccess(first)).toEqual(grant);
      expect(yield* findAccess(second)).toBeUndefined();
      expect(yield* listAccess(workspace.id)).toEqual([grant]);
      expect(yield* listAccess(other.id)).toEqual([]);
    }),
  );
}, 20_000);

test("concurrent grants for a client keep the winning identity and hash", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-access-"));
  await run(
    data.path,
    Effect.gen(function* () {
      const { id } = yield* createWorkspace("harbor");
      const [a, b] = yield* Effect.all(
        [grantAccess(id, "codex", first), grantAccess(id, "codex", second)],
        { concurrency: 2 },
      );
      expect(a.created).toBe(!b.created);
      expect(a.grant).toEqual(b.grant);
      const [byFirst, bySecond] = yield* Effect.all([findAccess(first), findAccess(second)]);
      expect(byFirst !== undefined).toBe(a.created);
      expect(bySecond !== undefined).toBe(b.created);
      expect([byFirst, bySecond]).toContainEqual(a.grant);
    }),
  );
}, 20_000);

test("revocation invalidates the grant even after regrant and leaves other clients and Workspaces alone", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-access-"));
  await run(
    data.path,
    Effect.gen(function* () {
      const { id } = yield* createWorkspace("harbor");
      const other = yield* createWorkspace("other");
      const { grant } = yield* grantAccess(id, "codex", first);
      const teammate = yield* grantAccess(id, "another", second);
      const separate = yield* grantAccess(other.id, "codex", "c".repeat(64));
      expect(yield* listAccess(id)).toEqual([teammate.grant, grant]);

      expect(yield* recordAccess(grant.id)).toBe(true);
      const used = yield* findAccess(first);
      expect(used?.lastUsedAt).toMatch(/^\d{4}-.*Z$/);
      expect(used).toEqual({ ...grant, lastUsedAt: used?.lastUsedAt });
      expect(yield* revokeAccess(id, "codex")).toEqual(used);
      expect(yield* revokeAccess(id, "codex")).toBeUndefined();

      const replacement = yield* grantAccess(id, "codex", "d".repeat(64));
      expect(replacement.created).toBe(true);
      expect(replacement.grant.id).not.toBe(grant.id);
      expect(yield* recordAccess(grant.id)).toBe(false);
      expect(yield* findAccess(first)).toBeUndefined();
      expect(yield* listAccess(id)).toEqual([teammate.grant, replacement.grant]);
      expect(yield* listAccess(other.id)).toEqual([separate.grant]);
    }),
  );
}, 20_000);

test("credential write failure rolls back a grant, but cleanup failure leaves it revoked", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-credentials-"));
  const access = createAccess({
    verifyDeveloper: (value) => value === "developer",
    verify: () => undefined,
    inspect: () => ({ state: "missing" }),
    issue: () => ({ digest: first, save: () => Effect.fail("write failed") }),
    remove: () => Effect.fail("cleanup failed"),
  });
  await run(
    data.path,
    Effect.gen(function* () {
      const { id } = yield* createWorkspace("Demo");
      const result = yield* access.authenticateDeveloper("developer", (developer) =>
        Effect.gen(function* () {
          expect(
            yield* Effect.flip(developer.grant(developer.authorize("access.grant", id), "codex")),
          ).toBe("write failed");
          expect(yield* listAccess(id)).toEqual([]);

          yield* grantAccess(id, "codex", first);
          expect(
            yield* Effect.flip(developer.revoke(developer.authorize("access.revoke", id), "codex")),
          ).toBe("cleanup failed");
          expect(yield* findAccess(first)).toBeUndefined();
          return true;
        }),
      );
      assert.ok(result);
    }),
  );
}, 20_000);

function reader(grant: { id: string }) {
  return createAccess({
    verifyDeveloper: () => false,
    verify: () => ({ id: grant.id, digest: first }),
    inspect: () => ({ state: "missing" }),
    issue: () => {
      throw new Error("Unexpected grant");
    },
    remove: () => Effect.void,
  });
}

test("revoking a grant during a read withholds both results and errors", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-revoke-"));
  await run(
    data.path,
    Effect.gen(function* () {
      const { id } = yield* createWorkspace("Demo");
      for (const outcome of [Effect.succeed("private result"), Effect.fail("private error")]) {
        const { grant } = yield* grantAccess(id, "codex", first);
        const access = reader(grant);
        const read = access.read("credential", "sources.read", (permission) =>
          Effect.gen(function* () {
            yield* requireRead(permission, "sources.read");
            yield* revokeAccess(id, "codex");
            yield* grantAccess(id, "codex", second);
            return yield* outcome;
          }),
        );
        expect(yield* Effect.flip(read)).toBe(accessDenied);
        yield* revokeAccess(id, "codex");
      }
    }),
  );
}, 20_000);

test("a read permission expires as soon as the granted operation ends", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-granted-"));
  await run(
    data.path,
    Effect.gen(function* () {
      const { id } = yield* createWorkspace("Demo");
      const { grant } = yield* grantAccess(id, "codex", first);
      const access = reader(grant);
      expect(
        yield* Effect.flip(
          access.read("credential", "sources.read", () => Effect.fail("read failed")),
        ),
      ).toBe("read failed");
      const permission = yield* access.read("credential", "sources.read", (read) =>
        Effect.succeed(read),
      );
      expect(yield* Effect.flip(requireRead(permission, "sources.read"))).toMatch(/authorization/i);
    }),
  );
}, 20000);

test("failed reads preserve the last successful use of the original grant", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-usage-"));
  await run(
    data.path,
    Effect.gen(function* () {
      const { id } = yield* createWorkspace("Demo");
      const { grant } = yield* grantAccess(id, "codex", first);
      const access = reader(grant);
      const fail = () =>
        Effect.flip(access.read("credential", "sources.read", () => Effect.fail("failed")));
      expect(yield* fail()).toBe("failed");
      expect((yield* findAccess(first))?.lastUsedAt).toBeNull();
      yield* access.read("credential", "sources.read", () => Effect.succeed("ok"));
      const used = yield* findAccess(first);
      expect(used?.lastUsedAt).toMatch(/^\d{4}-/);
      expect(yield* fail()).toBe("failed");
      expect((yield* findAccess(first))?.lastUsedAt).toBe(used?.lastUsedAt);
    }),
  );
}, 20_000);
