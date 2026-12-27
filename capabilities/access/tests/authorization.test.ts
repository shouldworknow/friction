import { Effect } from "effect";
import { assert, expect, test } from "vite-plus/test";
import { requireDeveloper, requireInstallation, requireRead } from "../index.ts";
import { DeveloperNotAuthenticated, PermissionRefused } from "../core/errors.ts";
import { createAccess, type Developer } from "../operations/access.ts";
import { authorizeRead, developer, withTestPermissions } from "../testing.ts";

const access = createAccess({
  verifyDeveloper: (value) => value === "local",
  verify: () => undefined,
  inspect: () => ({ state: "missing" }),
  issue: () => {
    throw new Error("Unexpected grant");
  },
  remove: () => Effect.void,
});

async function duringRequest<A, E>(operation: (developer: Developer) => Effect.Effect<A, E>) {
  const result = await Effect.runPromise(access.authenticateDeveloper("local", operation));
  assert.isDefined(result);
  return result;
}

async function outliveRequest<A, E>(work: (developer: Developer) => Effect.Effect<A, E>) {
  const unfinished = await duringRequest((actor) =>
    Effect.map(Effect.context(), (context) => Effect.provideContext(work(actor), context)),
  );
  return Effect.runPromise(unfinished);
}

const requireRemoval = (actor: Developer) =>
  requireDeveloper(actor.authorize("sources.remove", "harbor"), "sources.remove");
const requireCreation = (actor: Developer) =>
  requireInstallation(actor.installation("workspaces.create"), "workspaces.create");

test("a developer permission names its Workspace", async () => {
  expect(await duringRequest(requireRemoval)).toBe("harbor");
});

test("an installation permission allows its action", async () => {
  await expect(
    duringRequest((actor) => Effect.as(requireCreation(actor), "allowed")),
  ).resolves.toBe("allowed");
});

test.for([
  { kind: "a developer", check: requireRemoval },
  { kind: "an installation", check: requireCreation },
])("$kind permission ends with its request, even for work still running", async ({ check }) => {
  await expect(outliveRequest(check)).rejects.toBeInstanceOf(PermissionRefused);
});

test("a developer can't issue permissions after the request ends", async () => {
  const issuedLate = outliveRequest((actor) => Effect.suspend(() => requireRemoval(actor)));

  await expect(issuedLate).rejects.toBeInstanceOf(PermissionRefused);
});

test("a permission works only in its own request", async () => {
  const [elsewhere, afterwards] = await duringRequest((actor) => {
    const check = requireRemoval(actor);
    return Effect.all([Effect.flip(access.authenticateDeveloper("local", () => check)), check]);
  });

  expect(elsewhere).toBeInstanceOf(PermissionRefused);
  expect(afterwards).toBe("harbor");
});

test("nothing runs for a refused developer credential", async () => {
  const refused = access.authenticateDeveloper("wrong", () => Effect.die("The operation ran."));

  await expect(Effect.runPromise(refused)).rejects.toBeInstanceOf(DeveloperNotAuthenticated);
});

test("an operation without an answer isn't a refused credential", async () => {
  const answered = Effect.runPromise(access.authenticateDeveloper("local", () => Effect.void));

  await expect(answered).resolves.toBeUndefined();
});

const reading = authorizeRead("harbor", "sources.read");
const developing = developer.authorize("sources.read", "harbor");

test.for([
  { problem: "a copy of a permission", check: requireDeveloper({ ...developing }, "sources.read") },
  {
    problem: "an object with a Workspace ID",
    // @ts-expect-error An object with a Workspace ID is not a permission.
    check: requireRead({ workspaceId: "harbor" }, "sources.read"),
  },
  {
    problem: "a permission for another action",
    // @ts-expect-error The action must match.
    check: requireDeveloper(developing, "sources.remove"),
  },
  {
    problem: "a read permission where the developer's is needed",
    // @ts-expect-error A grant cannot issue developer permissions.
    check: requireDeveloper(reading, "sources.read"),
  },
  {
    problem: "a developer permission where a read permission is needed",
    // @ts-expect-error The caller kind must match.
    check: requireRead(developing, "sources.read"),
  },
  {
    problem: "a Workspace permission where an installation permission is needed",
    // @ts-expect-error An installation action requires an installation permission.
    check: requireInstallation(developing, "sources.read"),
  },
])("$problem is refused", async ({ check }) => {
  await expect(Effect.runPromise(withTestPermissions(check))).rejects.toBeInstanceOf(
    PermissionRefused,
  );
});
