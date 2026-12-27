import { Effect } from "effect";
import { workspaceRoute } from "../routes.ts";
import { accessContract } from "./contract.ts";

export const accessRoute = workspaceRoute(accessContract, (developer, workspace) => {
  const report = Effect.fn(function* (changed: boolean, client?: string) {
    const permission = developer.authorize("access.list", workspace.id);
    return { workspace, changed, grants: yield* developer.list(permission, client) };
  });

  return {
    list: () => report(false),
    grant: Effect.fn(function* ({ client }) {
      const permission = developer.authorize("access.grant", workspace.id);
      return yield* report(yield* developer.grant(permission, client), client);
    }),
    revoke: Effect.fn(function* ({ client }) {
      const permission = developer.authorize("access.revoke", workspace.id);
      return { workspace, changed: yield* developer.revoke(permission, client), grants: [] };
    }),
    status: ({ client }) => report(false, client),
    headers: Effect.fn(function* ({ client }) {
      const permission = developer.authorize("access.bearer", workspace.id);
      const bearer = yield* developer.bearer(permission, client);
      return { headers: bearer ? { Authorization: bearer } : {} };
    }),
  };
});
