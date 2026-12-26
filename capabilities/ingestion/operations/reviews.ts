import { requireDeveloper, type DeveloperAuthorization } from "@friction/access";
import { PermissionRefused } from "@friction/access/core";
import { randomUUID } from "node:crypto";
import { readableContent } from "@friction/sources";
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
  /** The whole session. The last `preview.added` Records are new. */
  records: readonly RedactedRecord[];
  timer: NodeJS.Timeout;
  expires: number;
};

/** How many reviews to hold at once, since each keeps a whole session in memory. */
const kept = 10;

function openReviews(timeoutMs: number) {
  const reviews = new Map<string, Review>();

  function start(preview: SourcePreview, records: readonly RedactedRecord[]) {
    if (!preview.added) return null;
    // A page that a person reloads or closes leaves its review behind.
    const [longestUnused] = reviews.keys();
    if (longestUnused !== undefined && reviews.size === kept) end(longestUnused);
    const id = randomUUID();
    reviews.set(id, {
      id,
      preview,
      records,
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
    reviews.delete(review.id);
    reviews.set(review.id, review);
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

function inspect({ records, preview }: Review, offset: number) {
  const start = records.length - preview.added + offset;
  const [first, ...rest] = records.slice(start, start + 10);
  if (!Number.isSafeInteger(offset) || offset < 0 || !first)
    return Effect.fail(new NoSuchAddition());
  return Effect.succeed({
    position: start + 1,
    records: fillPage([first, ...rest], 64 * 1024),
  });
}

function recordsAt({ records }: Review, positions: readonly number[]) {
  const wanted = [...new Set(positions)].toSorted((first, second) => first - second);
  return wanted.flatMap((position) => {
    const record = records[position - 1];
    return record ? [readableContent(position, record)] : [];
  });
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

const findReview = Effect.fn(function* (
  reviews: ReturnType<typeof openReviews>,
  authorize: AuthorizeImport,
  id: string,
) {
  const review = reviews.find(id);
  if (!review) return yield* Effect.fail(new PreviewUnavailable());
  const permission = yield* authorizeReview(authorize, review.preview.workspace.id);
  // Authorization can yield. Another request may have ended this review.
  if (reviews.find(id) !== review) return yield* Effect.fail(new PreviewUnavailable());
  return { review, permission };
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

  /** Records of the session in full, whether the Workspace has them already or not. */
  const read = Effect.fn(function* (
    authorize: AuthorizeImport,
    id: string,
    positions: readonly number[],
  ) {
    const { review } = yield* findReview(reviews, authorize, id);
    reviews.extend(review);
    return recordsAt(review, positions);
  });

  const confirm = Effect.fn(function* (authorize: AuthorizeImport, id: string) {
    const { review, permission } = yield* findReview(reviews, authorize, id);
    // End the review before saving, so that it can't be confirmed twice.
    reviews.end(review.id);
    const { source, added } = yield* confirmSource(permission, review.preview);
    return { sourceId: source.id, added };
  });

  const handle = Effect.fn(function* (authorize: AuthorizeImport, request: ReviewRequest) {
    const { review } = yield* findReview(reviews, authorize, request.previewId);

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
        confirm: () => confirm(authorize, review.id),
      }),
    );
  });
  return { prepare, handle, read, confirm };
});
