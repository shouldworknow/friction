import { Effect } from "effect";
import { assert, expect, test } from "vite-plus/test";
import { createAccess } from "../operations/access.ts";
import { requireDeveloper, requireInstallation, requireRead } from "../index.ts";
import { authorizeRead, developer, withTestPermissions } from "../testing.ts";

test("the developer's permissions and issuer expire with the authenticated request", async () => {
  const access = createAccess({
    verifyDeveloper: (value) => value === "local",
    verify: () => undefined,
    inspect: () => ({ state: "missing" }),
    issue: () => {
      throw new Error("Unexpected grant");
    },
    remove: () => Effect.void,
  });
  const request = access.authenticateDeveloper("local", (actor) =>
    Effect.gen(function* () {
      const permission = actor.authorize("sources.remove", "first");
      const check = requireDeveloper(permission, "sources.remove");
      expect(yield* check).toBe("first");
      expect(yield* Effect.flip(access.authenticateDeveloper("local", () => check))).toMatch(
        /authorization/i,
      );
      expect(yield* check).toBe("first");
      const install = actor.installation("workspaces.create");
      yield* requireInstallation(install, "workspaces.create");
      return { actor, check, install };
    }),
  );
  const issued = await Effect.runPromise(request);
  assert.isDefined(issued);
  const { actor, check, install } = issued;
  await expect(Effect.runPromise(check)).rejects.toMatch(/authorization/i);
  await expect(
    Effect.runPromise(requireInstallation(install, "workspaces.create")),
  ).rejects.toMatch(/authorization/i);
  await expect(
    Effect.runPromise(
      requireDeveloper(actor.authorize("sources.remove", "first"), "sources.remove"),
    ),
  ).rejects.toMatch(/authorization/i);
});

const deny = (check: Effect.Effect<unknown, string>) =>
  expect(Effect.runPromise(withTestPermissions(check))).rejects.toMatch(/authorization/i);

test("actions and caller kinds cannot be exchanged, copied or fabricated", async () => {
  const read = authorizeRead("first", "sources.read");
  const admin = developer.authorize("sources.read", "first");
  expect(
    await Effect.runPromise(withTestPermissions(requireDeveloper(admin, "sources.read"))),
  ).toBe("first");
  await deny(requireDeveloper({ ...admin }, "sources.read"));
  // @ts-expect-error a grant cannot issue developer permissions
  await deny(requireDeveloper(read, "sources.read"));
  // @ts-expect-error the action must match
  await deny(requireDeveloper(admin, "sources.remove"));
  // @ts-expect-error the caller kind must match
  await deny(requireRead(admin, "sources.read"));
  // @ts-expect-error an object with a Workspace ID is not a permission
  await deny(requireRead({ workspaceId: "first" }, "sources.read"));
  // @ts-expect-error an installation action requires an installation permission
  await deny(requireInstallation(admin, "sources.read"));
});
