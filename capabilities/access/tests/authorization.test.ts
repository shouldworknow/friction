import { Effect } from "effect";
import { assert, expect, test } from "vite-plus/test";
import {
  type Developer,
  requireWorkspaceDeveloper,
  requireDeveloper,
  requireReader,
} from "../index.ts";
import { DeveloperNotAuthenticated, PermissionRefused } from "../core/errors.ts";
import { createAccess } from "../operations/access.ts";
import { developer, duringTestRequest, readerIn } from "../testing.ts";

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
  requireWorkspaceDeveloper(actor.in("harbor"), "sources.remove");
const requireCreation = (actor: Developer) => requireDeveloper(actor, "workspaces.create");

test("a developer at work in a Workspace may act there", async () => {
  expect(await duringRequest(requireRemoval)).toBe("harbor");
});

test("a developer may act on the installation", async () => {
  await expect(
    duringRequest((actor) => Effect.as(requireCreation(actor), "allowed")),
  ).resolves.toBe("allowed");
});

test.for([
  { place: "a Workspace", check: requireRemoval },
  { place: "the installation", check: requireCreation },
])("permission in $place ends with its request, even for work still running", async ({ check }) => {
  await expect(outliveRequest(check)).rejects.toBeInstanceOf(PermissionRefused);
});

test("a developer can't start work in a Workspace after the request ends", async () => {
  const late = outliveRequest((actor) => Effect.suspend(() => requireRemoval(actor)));

  await expect(late).rejects.toBeInstanceOf(PermissionRefused);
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

const agent = readerIn("harbor");
const workspaceDeveloper = developer.in("harbor");

test("an agent may read the Workspace that its grant names", async () => {
  const check = duringTestRequest(requireReader(agent, "sources.read"));

  expect(await Effect.runPromise(check)).toBe("harbor");
});

test.for([
  {
    problem: "a copy of an identity",
    check: requireWorkspaceDeveloper({ ...workspaceDeveloper }, "sources.read"),
  },
  {
    problem: "an object with a Workspace ID",
    // @ts-expect-error An object with a Workspace ID identifies nobody.
    check: requireReader({ workspaceId: "harbor" }, "sources.read"),
  },
  {
    problem: "an action that no grant allows",
    // @ts-expect-error A grant allows only reading.
    check: requireReader(agent, "sources.remove"),
  },
  {
    problem: "an agent where the developer is needed",
    // @ts-expect-error A grant doesn't make an agent the developer.
    check: requireWorkspaceDeveloper(agent, "sources.read"),
  },
  {
    problem: "the developer where an agent is needed",
    // @ts-expect-error The kind of caller must match.
    check: requireReader(workspaceDeveloper, "sources.read"),
  },
  {
    problem: "a developer at work in one Workspace where the installation is concerned",
    // @ts-expect-error One Workspace doesn't stand for the installation.
    check: requireDeveloper(workspaceDeveloper, "workspaces.create"),
  },
  {
    problem: "a developer who works in no Workspace where one is needed",
    // @ts-expect-error The Workspace must be named first.
    check: requireWorkspaceDeveloper(developer, "sources.read"),
  },
])("$problem is refused", async ({ check }) => {
  await expect(Effect.runPromise(duringTestRequest(check))).rejects.toBeInstanceOf(
    PermissionRefused,
  );
});
