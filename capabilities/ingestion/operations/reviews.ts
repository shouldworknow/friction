import { requireDeveloper, type DeveloperAuthorization } from "@friction/access";
import { randomUUID } from "node:crypto";
import { previewSource, confirmSource, type SourcePreview } from "@friction/sources/changes";
import type { RedactedRecord, SourceImport } from "@friction/sources/core";
import type { WorkspaceSelection } from "@friction/workspaces";
import { Effect } from "effect";

type ImportPermission = DeveloperAuthorization<"ingestion.importCodex">;
export type AuthorizeImport = (workspaceId: string) => ImportPermission;

type ReviewRequest = { previewId: string } & (
  | { action: "inspect"; offset: number }
  | { action: "continue" }
  | { action: "confirm" }
  | { action: "cancel" }
);

type Pending = {
  preview: SourcePreview;
  position: number;
  additions: readonly RedactedRecord[];
  timer: NodeJS.Timeout;
  expires: number;
};

// Keep a large Record intact even if it fills a page by itself.
function inspect({ additions, position }: Pending, offset: number) {
  const records: RedactedRecord[] = [];
  let bytes = 0;
  for (const record of additions.slice(offset, offset + 10)) {
    bytes += Buffer.byteLength(JSON.stringify(record));
    if (bytes > 64 * 1024 && records.length) break;
    records.push(record);
  }
  return { position: position + offset, records };
}

function previews(timeoutMs: number) {
  const pending = new Map<string, Pending>();
  function discard(id: string) {
    clearTimeout(pending.get(id)?.timer);
    pending.delete(id);
  }
  function get(id: string) {
    const entry = pending.get(id);
    if (entry && performance.now() < entry.expires) return entry;
    discard(id);
    return undefined;
  }
  function store(preview: SourcePreview, records: readonly RedactedRecord[]) {
    const { added } = preview;
    if (!added) return null;
    const id = randomUUID();
    const timer = setTimeout(() => discard(id), timeoutMs).unref();
    pending.set(id, {
      preview,
      position: records.length - added + 1,
      additions: records.slice(-added),
      timer,
      expires: performance.now() + timeoutMs,
    });
    return id;
  }
  function close() {
    for (const id of pending.keys()) discard(id);
  }
  return { get, discard, store, close };
}

function review(entry: Pending, request: Exclude<ReviewRequest, { action: "confirm" | "cancel" }>) {
  switch (request.action) {
    case "inspect":
      if (
        !Number.isSafeInteger(request.offset) ||
        request.offset < 0 ||
        request.offset >= entry.additions.length
      )
        return Effect.fail("No additions at that position.");
      return Effect.succeed(inspect(entry, request.offset));
    case "continue":
      return Effect.succeed({ active: true });
  }
  throw new Error("Unsupported review request");
}

const unavailable = "This preview is unavailable or expired. Preview the import again.";

export const authorizeReview = Effect.fn(function* (
  authorize: AuthorizeImport,
  workspaceId: string,
) {
  const permission = authorize(workspaceId);
  if ((yield* requireDeveloper(permission, "ingestion.importCodex")) !== workspaceId)
    return yield* Effect.fail("Developer authorization required for this Workspace.");
  return permission;
});

export const openImportReviews = Effect.fn(function* (timeoutMs: number = 10 * 60_000) {
  const { get, discard, store, close } = previews(timeoutMs);
  yield* Effect.addFinalizer(() => Effect.sync(close));

  const prepare = Effect.fn(function* (
    permission: ImportPermission,
    selection: WorkspaceSelection,
    source: SourceImport,
    matches: (text: string, feedback: boolean) => Promise<boolean>,
  ) {
    const preview = yield* previewSource(permission, selection, source, matches);
    const { workspace, clients, outcome, added, sourceId, disclosureRefs } = preview;
    const previewId = store(preview, source.records);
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
    const { previewId } = request;
    const entry = get(previewId);
    if (!entry) return yield* Effect.fail(unavailable);
    const permission = yield* authorizeReview(authorize, entry.preview.workspace.id);
    // Authorization can yield. Another request may have consumed this review.
    if (get(previewId) !== entry) return yield* Effect.fail(unavailable);
    if (request.action !== "confirm" && request.action !== "cancel") {
      const response = yield* review(entry, request);
      entry.timer.refresh();
      entry.expires = performance.now() + timeoutMs;
      return response;
    }
    // Consume before yielding again so concurrent requests cannot both use the same consent.
    discard(previewId);
    if (request.action === "cancel") return { cancelled: true };
    const saved = yield* confirmSource(permission, entry.preview);
    return { sourceId: saved.source.id, added: saved.added };
  });
  return { prepare, handle };
});
