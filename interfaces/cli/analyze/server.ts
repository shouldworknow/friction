import { planSessionsAnalysis } from "@friction/analysis";
import { logUnexpected } from "@friction/diagnostics";
import { investigate, listRemovedSources } from "@friction/investigations";
import { Effect } from "effect";
import { workspaceRoute } from "../routes.ts";
import { SourceMissing } from "../sources/contract.ts";
import { analysesContract, NoSources } from "./contract.ts";

/** Handles Analyses for a server whose own files, `hidden`, no analyst may read. */
export const analysesRoute = (hidden: readonly string[]) =>
  workspaceRoute(analysesContract, (developer, { name: workspace }) => {
    const refusals = {
      SourcesUnavailable: () => Effect.fail(new SourceMissing({ workspace })),
      NothingToAnalyze: () => Effect.fail(new NoSources({ workspace })),
    };

    return {
      plan: ({ sources }) =>
        planSessionsAnalysis(developer, sources).pipe(
          Effect.map((planned) => ({ workspace, ...planned })),
          Effect.catchTags(refusals),
        ),
      analyze: Effect.fn(function* ({ sources, question, analyst, agentHome }) {
        const { investigation, isSaved } = yield* investigate(developer, {
          sources,
          question,
          analyst,
          agentHome,
          hidden,
        }).pipe(Effect.catchTags(refusals));
        // A Source can be removed while the analyst works. Not knowing must not cost the Findings.
        const removed = yield* listRemovedSources(developer, investigation).pipe(
          logUnexpected("sources.list", () => false),
          Effect.orElseSucceed(() => []),
        );
        return { workspace, investigation, removed, isSaved };
      }),
    };
  });
