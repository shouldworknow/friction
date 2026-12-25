import { requireDeveloper, type DeveloperAuthorization } from "@friction/access";
import { PermissionRefused } from "@friction/access/core";
import { randomUUID } from "node:crypto";
import { previewSource, confirmSource, type SourcePreview } from "@friction/sources/changes";
import { fillPage, type RedactedRecord, type SourceImport } from "@friction/sources/core";
import type { WorkspaceSelection } from "@friction/workspaces";
import { Effect, Match } from "effect";
import { NoSuchAddition, PreviewUnavailable } from "../core/errors.ts";

type ImportPermission = DeveloperAuthorization<"ingestion.importSession">;
export type AuthorizeImport = (workspaceId: string) => ImportPermission;

type ReviewRequest = { previewId: string } & (
  | { action: "inspect"; offset: number }
  | { action: "continue" }
  | { action: "confirm" }
  | { action: "cancel" }
);

type Review = {
  id: string;
  preview: SourcePreview;
  position: number;
  additions: readonly RedactedRecord[];
  timer: NodeJS.Timeout;
  expires: number;
};

function openReviews(timeoutMs: number) {
  const reviews = new Map<string, Review>();

  function start(preview: SourcePreview, records: readonly RedactedRecord[]) {
    const { added } = preview;
    if (!added) return null;
    const id = randomUUID();
    reviews.set(id, {
      id,
      preview,
      position: records.length - added + 1,
      additions: records.slice(-added),
      timer: setTimeout(() => end(id), timeoutMs).unref(),
      expires: performance.now() + timeoutMs,
    });
    return id;
  }

  function find(id: string) {
    const review = reviews.get(id);
    if (review && performance.now() < review.expires) return review;
    end(id);
    return undefined;
  }

  function extend(review: Review) {
    review.timer.refresh();
    review.expires = performance.now() + timeoutMs;
  }

  function end(id: string) {
    clearTimeout(reviews.get(id)?.timer);
    reviews.delete(id);
  }

  function close() {
    for (const id of reviews.keys()) end(id);
  }

  return { start, find, extend, end, close };
}

function inspect({ additions, position }: Review, offset: number) {
  const [first, ...rest] = additions.slice(offset, offset + 10);
  if (!Number.isSafeInteger(offset) || offset < 0 || !first)
    return Effect.fail(new NoSuchAddition());
  const records = fillPage([first, ...rest], 64 * 1024);
  return Effect.succeed({ position: position + offset, records });
}

export const authorizeReview = Effect.fn(function* (
  authorize: AuthorizeImport,
  workspaceId: string,
) {
  const permission = authorize(workspaceId);
  if ((yield* requireDeveloper(permission, "ingestion.importSession")) !== workspaceId)
    return yield* Effect.fail(new PermissionRefused());
  return permission;
});

export const openImportReviews = Effect.fn(function* (timeoutMs: number = 10 * 60_000) {
  const reviews = openReviews(timeoutMs);
  yield* Effect.addFinalizer(() => Effect.sync(reviews.close));

  const prepare = Effect.fn(function* (
    permission: ImportPermission,
    selection: WorkspaceSelection,
    source: SourceImport,
    matches: (text: string) => Promise<boolean>,
  ) {
    const preview = yield* previewSource(permission, selection, source, matches);
    const { workspace, clients, outcome, added, sourceId, disclosureRefs } = preview;
    const previewId = reviews.start(preview, source.records);
    return {
      workspace: workspace.name,
      clients,
      outcome,
      added,
      sourceId,
      disclosureRefs,
      previewId,
    };
  });

  const handle = Effect.fn(function* (authorize: AuthorizeImport, request: ReviewRequest) {
    const review = reviews.find(request.previewId);
    if (!review) return yield* Effect.fail(new PreviewUnavailable());
    const permission = yield* authorizeReview(authorize, review.preview.workspace.id);
    // Authorization can yield. Another request may have ended this review.
    if (reviews.find(review.id) !== review) return yield* Effect.fail(new PreviewUnavailable());

    return yield* Match.value(request).pipe(
      Match.discriminatorsExhaustive("action")({
        inspect: ({ offset }) =>
          inspect(review, offset).pipe(Effect.tap(Effect.sync(() => reviews.extend(review)))),
        continue: () => {
          reviews.extend(review);
          return Effect.succeed({ active: true });
        },
        cancel: () => {
          reviews.end(review.id);
          return Effect.succeed({ cancelled: true });
        },
        confirm: () => {
          // End the review before saving, so that it can't be confirmed twice.
          reviews.end(review.id);
          return confirmSource(permission, review.preview).pipe(
            Effect.map(({ source, added }) => ({ sourceId: source.id, added })),
          );
        },
      }),
    );
  });
  return { prepare, handle };
});
