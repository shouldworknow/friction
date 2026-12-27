import { planSessionsAnalysis } from "@friction/analysis";
import { logUnexpected } from "@friction/diagnostics";
import { investigate } from "@friction/investigations";
import { Effect } from "effect";
import { removedSince } from "../investigations/server.ts";
import { workspaceRoute } from "../routes.ts";
import { SourceMissing } from "../sources/contract.ts";
import { analysesContract, NoSources } from "./contract.ts";

/** Handles Analyses for a server whose own files, `hidden`, no analyst may read. */
export const analysesRoute = (hidden: readonly string[]) =>
  workspaceRoute(analysesContract, (developer, { id: workspaceId, name: workspace }) => {
    const read = developer.authorize("sources.read", workspaceId);
    const refusals = {
      SourcesUnavailable: () => Effect.fail(new SourceMissing({ workspace })),
      NothingToAnalyze: () => Effect.fail(new NoSources({ workspace })),
    };

    return {
      plan: ({ sources }) =>
        planSessionsAnalysis(read, sources).pipe(
          Effect.map((planned) => ({ workspace, ...planned })),
          Effect.catchTags(refusals),
        ),
      analyze: Effect.fn(function* ({ sources, question, analyst, agentHome }) {
        const investigation = yield* investigate(
          { read, investigate: developer.authorize("investigations.start", workspaceId) },
          { sources, question, analyst, agentHome, hidden },
        ).pipe(Effect.catchTags(refusals));
        // A Source can be removed while the analyst works. Not knowing must not cost the Findings.
        const removed = yield* removedSince(investigation, developer, workspaceId).pipe(
          logUnexpected("sources.list", () => false),
          Effect.orElseSucceed(() => []),
        );
        return { workspace, investigation, removed };
      }),
    };
  });
