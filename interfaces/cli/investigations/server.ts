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
  (developer, { name: workspace }) => {
    const missing = new InvestigationMissing({ workspace });

    return {
      list: () =>
        Effect.map(listInvestigations(developer), (investigations) => ({
          workspace,
          investigations,
        })),
      show: Effect.fn(function* ({ id }) {
        const investigation = yield* readInvestigation(developer, id);
        if (!investigation) return yield* Effect.fail(missing);
        const removed = yield* listRemovedSources(developer, investigation);
        return { workspace, investigation, removed };
      }),
      delete: Effect.fn(function* ({ id }) {
        if (!(yield* deleteInvestigation(developer, id))) return yield* Effect.fail(missing);
        return { deleted: id };
      }),
    };
  },
);
