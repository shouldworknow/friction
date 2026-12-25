import { copyFileSync, mkdtempDisposableSync, rmSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { requireRead, type Developer, type ReadAuthorization } from "@friction/access";
import { AccessDenied, CredentialNotRemoved, CredentialNotStored } from "@friction/access/core";
import { createAccess } from "@friction/access/testing";
import { Effect } from "effect";
import type { SqlClient } from "effect/sql";
import { beforeAll, expect, test } from "vite-plus/test";
import { serverCredentials } from "../../runtime/local/credentials.ts";
import { openDatabase } from "../../testing/sources.ts";

type Credentials = Parameters<typeof createAccess>[0];
type Reading = ReadAuthorization<"sources.read">;

async function openAccess() {
  await using setup = new AsyncDisposableStack();
  const database = setup.use(await openDatabase());
  const directory = setup.use(mkdtempDisposableSync(join(tmpdir(), "friction-access-"))).path;
  const credentials: Credentials = {
    ...serverCredentials(join(directory, "postgres"), randomBytes(32)),
    verifyDeveloper: () => true,
  };
  const opened = setup.move();

  return { database, directory, credentials, [Symbol.asyncDispose]: () => opened.disposeAsync() };
}

let shared: Awaited<ReturnType<typeof openAccess>>;

beforeAll(async () => {
  shared = await openAccess();

  return () => shared[Symbol.asyncDispose]();
}, 30_000);

/** Opens an empty Workspace. A test can replace how credentials are saved or deleted. */
async function openWorkspace(replaced: Partial<Credentials> = {}) {
  const { database, credentials } = shared;
  const { id } = await database.createWorkspace();
  const access = createAccess({ ...credentials, ...replaced });
  const asDeveloper = <A, E>(
    operation: (developer: Developer) => Effect.Effect<A, E, SqlClient.SqlClient>,
  ) => access.authenticateDeveloper(undefined, operation);

  const grant = (client: string) =>
    asDeveloper((developer) => developer.grant(developer.authorize("access.grant", id), client));
  const revoke = (client: string) =>
    asDeveloper((developer) => developer.revoke(developer.authorize("access.revoke", id), client));

  return {
    id,
    grant: (client: string) => database.run(grant(client)),
    revoke: (client: string) => database.run(revoke(client)),
    replaceGrant: (client: string) => Effect.andThen(revoke(client), grant(client)),
    list: () =>
      database.run(
        asDeveloper((developer) => developer.list(developer.authorize("access.list", id))),
      ),
    credential: (client: string) =>
      database.run(
        asDeveloper((developer) =>
          developer.bearer(developer.authorize("access.bearer", id), client),
        ),
      ),
    read: <A, E>(
      credential: string | undefined,
      operation: (permission: Reading) => Effect.Effect<A, E, SqlClient.SqlClient>,
    ) => database.run(access.read(credential, "sources.read", operation)),
  };
}

async function openGrantedWorkspace(client = "codex") {
  const workspace = await openWorkspace();
  await workspace.grant(client);
  return { ...workspace, granted: await workspace.credential(client) };
}

const isoDate = /^\d{4}-.*Z$/;
const workspaceId = (permission: Reading) => requireRead(permission, "sources.read");

function grantIdIn(credential = "") {
  const [, id = ""] = /^Bearer ([^.]+)\./.exec(credential) ?? [];
  return id;
}

const credentialFile = (credential: string | undefined) =>
  join(shared.directory, `grant-${grantIdIn(credential)}.token`);

test("a client reads the Workspace it was granted", async () => {
  const { id, granted, read } = await openGrantedWorkspace();

  expect(await read(granted, workspaceId)).toBe(id);
});

test("a client without a grant has no credential to read with", async () => {
  const { credential, read } = await openGrantedWorkspace("codex");

  expect(await credential("another")).toBeUndefined();
  await expect(read(undefined, workspaceId)).rejects.toBeInstanceOf(AccessDenied);
});

test("a grant is listed with its client, its dates and the state of its credential", async () => {
  const { list } = await openGrantedWorkspace();

  const grants = await list();

  const grantedAt = grants?.[0]?.grantedAt;
  expect(grantedAt).toMatch(isoDate);
  expect(grants).toEqual([{ client: "codex", grantedAt, lastUsedAt: null, credential: "ready" }]);
});

test("a Workspace lists its own grants by client", async () => {
  const workspace = await openGrantedWorkspace("codex");
  await workspace.grant("another");
  await openGrantedWorkspace("elsewhere");

  expect(await workspace.list()).toMatchObject([{ client: "another" }, { client: "codex" }]);
});

test("granting access again keeps the same credential", async () => {
  const workspace = await openGrantedWorkspace();

  expect(await workspace.grant("codex")).toBe(false);

  expect(await workspace.credential("codex")).toBe(workspace.granted);
});

test("simultaneous grants to a client make one grant that works", async () => {
  const workspace = await openWorkspace();

  const created = await Promise.all([workspace.grant("codex"), workspace.grant("codex")]);

  expect(created.filter(Boolean)).toHaveLength(1);
  expect(await workspace.list()).toMatchObject([{ client: "codex", credential: "ready" }]);
  expect(await workspace.read(await workspace.credential("codex"), workspaceId)).toBe(workspace.id);
});

test("only a successful read counts as use, and only for its own grant", async () => {
  const { granted, grant, list, read } = await openGrantedWorkspace("codex");
  await grant("another");

  await expect(read(granted, () => Effect.fail("read failed"))).rejects.toBe("read failed");
  expect(await list()).toMatchObject([{ lastUsedAt: null }, { lastUsedAt: null }]);

  await read(granted, workspaceId);
  const grants = await list();
  expect(grants).toMatchObject([{ client: "another", lastUsedAt: null }, { client: "codex" }]);
  expect(grants?.[1]?.lastUsedAt).toMatch(isoDate);
});

test("a grant can be revoked once, which ends its access", async () => {
  const { granted, list, read, revoke } = await openGrantedWorkspace();

  expect(await revoke("codex")).toBe(true);

  expect(await list()).toEqual([]);
  await expect(read(granted, workspaceId)).rejects.toBeInstanceOf(AccessDenied);
  expect(await revoke("codex")).toBe(false);
});

test("revoking a grant leaves other clients and Workspaces alone", async () => {
  const workspace = await openGrantedWorkspace("codex");
  const other = await openGrantedWorkspace("codex");
  await workspace.grant("another");

  await workspace.revoke("codex");

  expect(await workspace.list()).toMatchObject([{ client: "another" }]);
  expect(await other.list()).toMatchObject([{ client: "codex" }]);
});

test("granting access again doesn't revive the revoked grant or its last use", async () => {
  const { granted, grant, list, read, revoke } = await openGrantedWorkspace();
  await read(granted, workspaceId);
  await revoke("codex");

  expect(await grant("codex")).toBe(true);

  await expect(read(granted, workspaceId)).rejects.toBeInstanceOf(AccessDenied);
  expect(await list()).toMatchObject([{ client: "codex", lastUsedAt: null }]);
});

test.for([
  { outcome: "result", finish: Effect.succeed("private result") },
  { outcome: "error", finish: Effect.fail("private error") },
])("a read withholds its $outcome if its grant is replaced meanwhile", async ({ finish }) => {
  const { granted, read, replaceGrant } = await openGrantedWorkspace();
  const replacing = () => Effect.andThen(replaceGrant("codex"), finish);

  await expect(read(granted, replacing)).rejects.toBeInstanceOf(AccessDenied);
});

test("a grant is undone if its credential can't be saved", async () => {
  const workspace = await openWorkspace({
    issue: () => ({ digest: "unsaved", save: () => Effect.fail(new CredentialNotStored()) }),
  });

  await expect(workspace.grant("codex")).rejects.toBeInstanceOf(CredentialNotStored);

  expect(await workspace.list()).toEqual([]);
});

test("a grant stays revoked if its credential can't be deleted", async () => {
  const workspace = await openWorkspace({ remove: () => Effect.fail(new CredentialNotRemoved()) });
  await workspace.grant("codex");

  await expect(workspace.revoke("codex")).rejects.toBeInstanceOf(CredentialNotRemoved);

  expect(await workspace.list()).toEqual([]);
});

test("a lost credential is replaced only after revoking the grant", async () => {
  const workspace = await openGrantedWorkspace();
  rmSync(credentialFile(workspace.granted));

  expect(await workspace.grant("codex")).toBe(false);
  expect(await workspace.list()).toMatchObject([{ credential: "missing" }]);
  expect(await workspace.credential("codex")).toBeUndefined();

  await workspace.revoke("codex");
  await workspace.grant("codex");
  expect(await workspace.list()).toMatchObject([{ credential: "ready" }]);
});

test("a changed credential is invalid", async () => {
  const workspace = await openGrantedWorkspace();
  writeFileSync(credentialFile(workspace.granted), "a".repeat(64));

  expect(await workspace.list()).toMatchObject([{ credential: "invalid" }]);
  expect(await workspace.credential("codex")).toBeUndefined();
  await expect(workspace.read(workspace.granted, workspaceId)).rejects.toBeInstanceOf(AccessDenied);
});

function savedCredential(credential: string | undefined) {
  const saved = shared.credentials.inspect(grantIdIn(credential));
  if (saved.state !== "ready") throw new Error(`The credential is ${saved.state}.`);
  return saved.bearer;
}

test("a credential copied from another grant is invalid", async () => {
  const workspace = await openGrantedWorkspace();
  const other = await openGrantedWorkspace();
  copyFileSync(credentialFile(other.granted), credentialFile(workspace.granted));
  const copied = savedCredential(workspace.granted);

  expect(await workspace.list()).toMatchObject([{ credential: "invalid" }]);
  await expect(workspace.read(copied, workspaceId)).rejects.toBeInstanceOf(AccessDenied);
});
