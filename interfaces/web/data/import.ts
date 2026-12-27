import type { DeveloperPermissions } from "@friction/access";
import { agentHome } from "@friction/agent-home";
import type { openSessionImports } from "@friction/ingestion";
import type { SourceType } from "@friction/sources/core";
import { Effect } from "effect";
import { resolved } from "./agent-home.ts";
import { named, type Runners } from "./operations.ts";
import { reviewEnded, SessionDiffers } from "./problems.ts";
import { opened } from "./sources.ts";

export type Imports = Effect.Success<ReturnType<typeof openSessionImports>>;

const authorizeImport = (developer: DeveloperPermissions) => (id: string) =>
  developer.authorize("ingestion.importSession", id);

const homeOf = (agent: SourceType) => resolved(agent, agentHome);

export const importData = (runners: Runners, imports: Imports) => ({
  ...sessionData(runners, imports),
  ...reviewData(runners, imports),
});

function sessionData({ answer }: Runners, { everywhere }: Imports) {
  return {
    sessions: (workspace: string, search: string) =>
      answer("sessions", (developer) =>
        Effect.gen(function* () {
          const homes = yield* Effect.all({ claude: homeOf("claude"), codex: homeOf("codex") });
          const resolution = developer.installation("workspaces.resolve");
          const authorize = authorizeImport(developer);
          return yield* everywhere.list(resolution, authorize, named(workspace), homes, search);
        }),
      ),
    review: (workspace: string, session: string) =>
      answer("review", (developer) =>
        Effect.gen(function* () {
          const resolution = developer.installation("workspaces.resolve");
          const authorize = authorizeImport(developer);
          const review = yield* everywhere.review(resolution, authorize, named(workspace), session);
          if (review.outcome === "conflict") return yield* Effect.fail(new SessionDiffers());
          const added = review.moments.filter(({ position }) => position >= review.from);
          return {
            id: review.previewId,
            workspace: review.workspace,
            title: review.title,
            agent: review.agent,
            source: review.sourceId,
            digest: review.digest,
            from: review.from,
            added: review.added,
            hiddenCredentials: added.reduce((sum, { hidden }) => sum + hidden, 0),
            readers: review.clients,
            exposed: review.disclosureRefs,
            moments: review.moments,
          };
        }),
      ),
  };
}

function reviewData({ read, answer }: Runners, { reviews }: Imports) {
  return {
    reviewedRecords: (previewId: string, positions: number[]) =>
      answer("reviewedRecords", (developer) =>
        reviews
          .read(authorizeImport(developer), previewId, opened(positions))
          .pipe(
            Effect.catchTag("PreviewUnavailable", () => Effect.succeed({ problem: reviewEnded })),
          ),
      ),
    keepReview: (previewId: string) =>
      read("keepReview", (developer) =>
        reviews.keepOpen(authorizeImport(developer), previewId).pipe(
          Effect.as(true),
          Effect.catchTag("PreviewUnavailable", () => Effect.succeed(false)),
        ),
      ),
    confirm: (previewId: string) =>
      answer("confirm", (developer) =>
        reviews
          .confirm(authorizeImport(developer), previewId)
          .pipe(Effect.map(({ sourceId, added }) => ({ source: sourceId, added }))),
      ),
    cancel: (previewId: string) =>
      read("cancel", (developer) =>
        reviews
          .cancel(authorizeImport(developer), previewId)
          .pipe(Effect.catchTag("PreviewUnavailable", () => Effect.void)),
      ),
  };
}
