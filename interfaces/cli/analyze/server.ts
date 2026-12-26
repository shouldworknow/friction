import type { Developer } from "@friction/access";
import { analyzeSessions, planSessionsAnalysis } from "@friction/analysis";
import { resolveWorkspace } from "@friction/workspaces";
import { Effect } from "effect";
import { SourceMissing } from "../sources/contract.ts";
import { NoSources, type AnalysesRequest } from "./contract.ts";

/** Handles Analyses for a server whose own files, `hidden`, no analyst may read. */
export const manageAnalyses = (hidden: readonly string[]) =>
  Effect.fn(function* (request: typeof AnalysesRequest.Type, developer: Developer) {
    const { id: workspaceId, name: workspace } = yield* resolveWorkspace(
      developer.installation("workspaces.resolve"),
      request.selection,
    );
    const permission = developer.authorize("sources.read", workspaceId);
    const { sources } = request;
    const outcome = Effect.gen(function* () {
      if (request.action === "plan") return yield* planSessionsAnalysis(permission, sources);
      const { question, analyst, agentHome } = request;
      return yield* analyzeSessions(permission, { sources, question, analyst, agentHome, hidden });
    });
    return yield* outcome.pipe(
      Effect.map((result) => ({ workspace, ...result })),
      Effect.catchTags({
        SourcesUnavailable: () => Effect.fail(new SourceMissing({ workspace })),
        NothingToAnalyze: () => Effect.fail(new NoSources({ workspace })),
      }),
    );
  });
