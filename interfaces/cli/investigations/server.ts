import {
  deleteInvestigation,
  listInvestigations,
  listRemovedSources,
  readInvestigation,
} from "@friction/investigations";
import { Effect } from "effect";
import { workspaceRoute } from "../routes.ts";
import { InvestigationMissing, investigationsContract } from "./contract.ts";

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
        const removed = yield* listRemovedSources(
          developer.authorize("sources.list", workspaceId),
          investigation,
        );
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
