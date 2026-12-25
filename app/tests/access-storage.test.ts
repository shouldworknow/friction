import { randomUUID } from "node:crypto";
import { mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { accessDenied, requireRead, type ReadAuthorization } from "@friction/access";
import {
  createAccess,
  findAccess,
  grantAccess,
  listAccess,
  recordAccess,
  revokeAccess,
} from "@friction/access/testing";
import { Effect } from "effect";
import type { SqlClient } from "effect/sql";
import { beforeAll, expect, test } from "vite-plus/test";
import { run } from "../testing/database.ts";
import { openDatabase } from "../testing/sources.ts";
import { createWorkspace } from "../testing/workspaces.ts";

let database: Awaited<ReturnType<typeof openDatabase>>;

beforeAll(async () => {
  database = await openDatabase();

  return () => database[Symbol.asyncDispose]();
}, 30_000);

async function openWorkspace() {
  const { id } = await database.createWorkspace();

  return {
    id,
    grant: async (client: string) => {
      const digest = randomUUID();
      const { grant } = await database.run(grantAccess(id, client, digest));
      return { grant, digest };
    },
    revoke: (client: string) => database.run(revokeAccess(id, client)),
    list: () => database.run(listAccess(id)),
  };
}

const find = (digest: string) => database.run(findAccess(digest));
const recordUse = (grant: { id: string }) => database.run(recordAccess(grant.id));

test("a grant describes its client and dates, but not its credential", async () => {
  const workspace = await openWorkspace();

  const { grant } = await workspace.grant("codex");

  expect(grant.id).toMatch(/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/);
  expect(grant).toEqual({
    id: grant.id,
    workspaceId: workspace.id,
    client: "codex",
    grantedAt: new Date(grant.grantedAt).toISOString(),
    lastUsedAt: null,
  });
});

test("a grant survives a restart", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-restart-"));
  const digest = randomUUID();
  const { grant } = await run(
    data.path,
    Effect.flatMap(createWorkspace("harbor"), ({ id }) => grantAccess(id, "codex", digest)),
  );

  expect(await run(data.path, findAccess(digest))).toEqual(grant);
}, 20_000);

test("a credential finds only its own grant", async () => {
  const workspace = await openWorkspace();
  const codex = await workspace.grant("codex");
  const another = await workspace.grant("another");

  expect(await find(codex.digest)).toEqual(codex.grant);
  expect(await find(another.digest)).toEqual(another.grant);
  expect(await find(randomUUID())).toBeUndefined();
});

test("a Workspace lists its own grants by client", async () => {
  const workspace = await openWorkspace();
  const other = await openWorkspace();
  const codex = await workspace.grant("codex");
  const another = await workspace.grant("another");
  await other.grant("codex");

  expect(await workspace.list()).toEqual([another.grant, codex.grant]);
});

test("simultaneous grants to a client save one grant, for one of the credentials", async () => {
  const workspace = await openWorkspace();
  const digests = [randomUUID(), randomUUID()];

  const attempts = await Promise.all(
    digests.map((digest) => database.run(grantAccess(workspace.id, "codex", digest))),
  );

  const [saved] = await workspace.list();
  expect(attempts.map(({ grant }) => grant)).toEqual([saved, saved]);
  const created = attempts.map((attempt) => attempt.created);
  expect(created.filter(Boolean)).toHaveLength(1);
  const found = await Promise.all(digests.map(find));
  expect(found.map((grant) => grant?.id === saved?.id)).toEqual(created);
});

test("recording use changes only when the grant was last used", async () => {
  const workspace = await openWorkspace();
  const { grant, digest } = await workspace.grant("codex");

  expect(await recordUse(grant)).toBe(true);

  const used = await find(digest);
  expect(used?.lastUsedAt).toMatch(/^\d{4}-.*Z$/);
  expect({ ...used, lastUsedAt: null }).toEqual(grant);
});

test("revoking a grant returns it as it was last saved", async () => {
  const workspace = await openWorkspace();
  const { grant, digest } = await workspace.grant("codex");
  await recordUse(grant);
  const used = await find(digest);

  expect(await workspace.revoke("codex")).toEqual(used);
});

test("a grant can only be revoked once", async () => {
  const workspace = await openWorkspace();
  await workspace.grant("codex");
  await workspace.revoke("codex");

  expect(await workspace.revoke("codex")).toBeUndefined();
});

test("revoking a grant leaves other clients and Workspaces alone", async () => {
  const workspace = await openWorkspace();
  const other = await openWorkspace();
  await workspace.grant("codex");
  const another = await workspace.grant("another");
  const separate = await other.grant("codex");

  await workspace.revoke("codex");

  expect(await workspace.list()).toEqual([another.grant]);
  expect(await other.list()).toEqual([separate.grant]);
});

test("granting access again doesn't revive the revoked grant", async () => {
  const workspace = await openWorkspace();
  const revoked = await workspace.grant("codex");
  await workspace.revoke("codex");

  const replacement = await workspace.grant("codex");

  expect(replacement.grant.id).not.toBe(revoked.grant.id);
  expect(await find(revoked.digest)).toBeUndefined();
  expect(await recordUse(revoked.grant)).toBe(false);
  expect(await workspace.list()).toEqual([replacement.grant]);
});

const credentials: Parameters<typeof createAccess>[0] = {
  verifyDeveloper: () => false,
  verify: () => undefined,
  inspect: () => ({ state: "missing" }),
  issue: () => {
    throw new Error("Unexpected grant");
  },
  remove: () => Effect.void,
};

test("a grant is undone if its credential can't be saved", async () => {
  const workspace = await openWorkspace();
  const access = createAccess({
    ...credentials,
    verifyDeveloper: () => true,
    issue: () => ({ digest: randomUUID(), save: () => Effect.fail("write failed") }),
  });

  const grant = access.authenticateDeveloper("developer", (developer) =>
    developer.grant(developer.authorize("access.grant", workspace.id), "codex"),
  );

  await expect(database.run(grant)).rejects.toBe("write failed");
  expect(await workspace.list()).toEqual([]);
});

test("a grant stays revoked if its credential can't be deleted", async () => {
  const workspace = await openWorkspace();
  await workspace.grant("codex");
  const access = createAccess({
    ...credentials,
    verifyDeveloper: () => true,
    remove: () => Effect.fail("cleanup failed"),
  });

  const revoke = access.authenticateDeveloper("developer", (developer) =>
    developer.revoke(developer.authorize("access.revoke", workspace.id), "codex"),
  );

  await expect(database.run(revoke)).rejects.toBe("cleanup failed");
  expect(await workspace.list()).toEqual([]);
});

async function openReader() {
  const workspace = await openWorkspace();
  const { grant, digest } = await workspace.grant("codex");
  const access = createAccess({ ...credentials, verify: () => ({ id: grant.id, digest }) });

  return {
    workspaceId: workspace.id,
    read: <A, E>(
      operation: (
        permission: ReadAuthorization<"sources.read">,
      ) => Effect.Effect<A, E, SqlClient.SqlClient>,
    ) => database.run(access.read("credential", "sources.read", operation)),
    lastUsedAt: async () => (await find(digest))?.lastUsedAt,
  };
}

test.for([
  { outcome: "result", finish: Effect.succeed("private result") },
  { outcome: "error", finish: Effect.fail("private error") },
])("a read withholds its $outcome if its grant is replaced meanwhile", async ({ finish }) => {
  const { workspaceId, read } = await openReader();
  const replaceGrant = Effect.andThen(
    revokeAccess(workspaceId, "codex"),
    grantAccess(workspaceId, "codex", randomUUID()),
  );

  await expect(read(() => Effect.andThen(replaceGrant, finish))).rejects.toBe(accessDenied);
});

test("a client reads the Workspace it was granted", async () => {
  const { workspaceId, read } = await openReader();

  const allowed = await read((permission) => requireRead(permission, "sources.read"));

  expect(allowed).toBe(workspaceId);
});

test("permission to read ends with the read", async () => {
  const { read } = await openReader();

  const permission = await read(Effect.succeed);

  await expect(database.run(requireRead(permission, "sources.read"))).rejects.toMatch(
    /authorization/i,
  );
});

test("only a successful read counts as use", async () => {
  const { read, lastUsedAt } = await openReader();
  const failedRead = () => read(() => Effect.fail("read failed"));

  await expect(failedRead()).rejects.toBe("read failed");
  expect(await lastUsedAt()).toBeNull();

  await read(() => Effect.succeed("Sources"));
  const used = await lastUsedAt();
  expect(used).toMatch(/^\d{4}-/);

  await expect(failedRead()).rejects.toBe("read failed");
  expect(await lastUsedAt()).toBe(used);
});
