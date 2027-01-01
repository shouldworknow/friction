import { agentHome } from "@friction/agent-home";
import type { openSessionImports } from "@friction/ingestion";
import { Effect } from "effect";
import { named, type Runners } from "./operations.ts";
import { reviewEnded, SessionDiffers } from "./problems.ts";
import { opened } from "./sources.ts";

export type Imports = Effect.Success<ReturnType<typeof openSessionImports>>;

export const importData = (runners: Runners, imports: Imports) => ({
  ...sessionData(runners, imports),
  ...reviewData(runners, imports),
});

function sessionData({ answer }: Runners, { everywhere }: Imports) {
  return {
    sessions: (workspace: string, search: string) =>
      answer("sessions", (developer) =>
        Effect.gen(function* () {
          const homes = yield* Effect.all({
            claude: agentHome("claude"),
            codex: agentHome("codex"),
          });
          return yield* everywhere.list(developer, named(workspace), homes, search);
        }),
      ),
    review: (workspace: string, session: string) =>
      answer("review", (developer) =>
        Effect.gen(function* () {
          const review = yield* everywhere.review(developer, named(workspace), session);
          if (review.outcome === "conflict") return yield* Effect.fail(new SessionDiffers());
          return {
            id: review.previewId,
            workspace: review.workspace,
            title: review.title,
            agent: review.agent,
            source: review.sourceId,
            digest: review.digest,
            from: review.from,
            added: review.added,
            clients: review.clients,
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
          .read(developer, previewId, opened(positions))
          .pipe(
            Effect.catchTag("PreviewUnavailable", () => Effect.succeed({ problem: reviewEnded })),
          ),
      ),
    keepReview: (previewId: string) =>
      read("keepReview", (developer) =>
        reviews.keepOpen(developer, previewId).pipe(
          Effect.as(true),
          Effect.catchTag("PreviewUnavailable", () => Effect.succeed(false)),
        ),
      ),
    confirm: (previewId: string) =>
      answer("confirm", (developer) =>
        reviews
          .confirm(developer, previewId)
          .pipe(Effect.map(({ sourceId, added }) => ({ source: sourceId, added }))),
      ),
    cancel: (previewId: string) =>
      read("cancel", (developer) =>
        reviews
          .cancel(developer, previewId)
          .pipe(Effect.catchTag("PreviewUnavailable", () => Effect.void)),
      ),
  };
}
