import type { Developer } from "@friction/access";
import {
  deleteInvestigation,
  listInvestigations,
  readInvestigation,
} from "@friction/investigations";
import type { Investigation } from "@friction/investigations/core";
import { sourceCatalog } from "@friction/sources";
import { Effect } from "effect";
import { workspaceRoute } from "../routes.ts";
import { InvestigationMissing, investigationsContract } from "./contract.ts";

/** The Sources an Investigation examined that are gone by now. */
export const removedSince = Effect.fn(function* (
  { sources }: Investigation,
  developer: Developer,
  workspaceId: string,
) {
  const catalog = yield* sourceCatalog(developer.authorize("sources.list", workspaceId));
  const present = new Set(catalog.map((source) => source.id));
  return sources.map((source) => source.id).filter((id) => !present.has(id));
});

export const investigationsRoute = workspaceRoute(
  investigationsContract,
  (developer, { id: workspaceId, name: workspace }) => {
    const missing = new InvestigationMissing({ workspace });

    return {
      list: () =>
        Effect.map(
          listInvestigations(developer.authorize("investigations.list", workspaceId)),
          (investigations) => ({ workspace, investigations }),
        ),
      show: Effect.fn(function* ({ id }) {
        const permission = developer.authorize("investigations.read", workspaceId);
        const investigation = yield* readInvestigation(permission, id);
        if (!investigation) return yield* Effect.fail(missing);
        const removed = yield* removedSince(investigation, developer, workspaceId);
        return { workspace, investigation, removed };
      }),
      delete: Effect.fn(function* ({ id }) {
        const permission = developer.authorize("investigations.delete", workspaceId);
        if (!(yield* deleteInvestigation(permission, id))) return yield* Effect.fail(missing);
        return { deleted: id };
      }),
    };
  },
);
