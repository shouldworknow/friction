import type { Access } from "@friction/access";
import { Effect } from "effect";
import { workspaceRoute } from "../routes.ts";
import { accessContract } from "./contract.ts";

export const accessRoute = (grants: Access["grants"]) =>
  workspaceRoute(accessContract, (developer, workspace) => {
    const report = Effect.fn(function* (changed: boolean, client?: string) {
      return { workspace, changed, grants: yield* grants.list(developer, client) };
    });

    return {
      list: () => report(false),
      grant: Effect.fn(function* ({ client }) {
        return yield* report(yield* grants.grant(developer, client), client);
      }),
      revoke: Effect.fn(function* ({ client }) {
        return { workspace, changed: yield* grants.revoke(developer, client), grants: [] };
      }),
      status: ({ client }) => report(false, client),
      headers: Effect.fn(function* ({ client }) {
        const bearer = yield* grants.bearer(developer, client);
        return { headers: bearer ? { Authorization: bearer } : {} };
      }),
    };
  });
