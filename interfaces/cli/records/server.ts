import { findRecords } from "@friction/sources";
import { Effect } from "effect";
import { workspaceRoute } from "../routes.ts";
import { SourceMissing } from "../sources/contract.ts";
import { recordsContract } from "./contract.ts";

export const recordsRoute = workspaceRoute(
  recordsContract,
  (developer, { id: workspaceId, name: workspace }) => ({
    find: ({ sourceId, offset, tool, status, search }) => {
      const criteria = {
        ...(sourceId && { sourceIds: [sourceId] as const }),
        ...(tool && { tool }),
        ...(status && { status }),
        ...(search && { search }),
      };
      return findRecords(developer.authorize("sources.read", workspaceId), criteria, offset).pipe(
        Effect.map((page) => ({ workspace, ...page })),
        Effect.catchTag("SourcesUnavailable", () => Effect.fail(new SourceMissing({ workspace }))),
      );
    },
  }),
);
