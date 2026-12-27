import type { Developer } from "@friction/access";
import { planSessionsAnalysis } from "@friction/analysis";
import { logUnexpected } from "@friction/diagnostics";
import { investigate } from "@friction/investigations";
import { resolveWorkspace } from "@friction/workspaces";
import { Effect } from "effect";
import { removedSince } from "../investigations/server.ts";
import { SourceMissing } from "../sources/contract.ts";
import { NoSources, type AnalysesRequest } from "./contract.ts";

/** Handles Analyses for a server whose own files, `hidden`, no analyst may read. */
export const manageAnalyses = (hidden: readonly string[]) =>
  Effect.fn(function* (request: typeof AnalysesRequest.Type, developer: Developer) {
    const { id: workspaceId, name: workspace } = yield* resolveWorkspace(
      developer.installation("workspaces.resolve"),
      request.selection,
    );
    const read = developer.authorize("sources.read", workspaceId);
    const outcome = Effect.gen(function* () {
      if (request.action === "plan")
        return { workspace, ...(yield* planSessionsAnalysis(read, request.sources)) };
      const { sources, question, analyst, agentHome } = request;
      const investigation = yield* investigate(
        { read, investigate: developer.authorize("investigations.start", workspaceId) },
        { sources, question, analyst, agentHome, hidden },
      );
      // A Source can be removed while the analyst works. Not knowing must not cost the Findings.
      const removed = yield* removedSince(investigation, developer, workspaceId).pipe(
        logUnexpected("sources.list", () => false),
        Effect.orElseSucceed(() => []),
      );
      return { workspace, investigation, removed };
    });
    return yield* outcome.pipe(
      Effect.catchTags({
        SourcesUnavailable: () => Effect.fail(new SourceMissing({ workspace })),
        NothingToAnalyze: () => Effect.fail(new NoSources({ workspace })),
      }),
    );
  });
