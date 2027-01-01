import { readRecordsAt, sourceSummaries, sourceTimeline } from "@friction/sources";
import { SourceId } from "@friction/sources/core";
import { Effect, Schema } from "effect";
import { findWorkspace, type Runners } from "./operations.ts";

const recordsAtOnce = 20;
const isSourceId = Schema.is(SourceId);

/** The positions of the Records that a person opened, as far as one request reads them. */
export const opened = (positions: readonly number[]) =>
  positions
    .filter((position) => Number.isSafeInteger(position) && position > 0)
    .slice(0, recordsAtOnce);

export function sourceData({ read, readOrExplain }: Runners) {
  return {
    sources: (workspace: string) =>
      read("sources", (developer) =>
        Effect.gen(function* () {
          const found = yield* findWorkspace(developer, workspace);
          if (!found) return undefined;
          return yield* sourceSummaries(developer.authorize("sources.list", found.id));
        }),
      ),
    source: (workspace: string, source: string) =>
      readOrExplain("source", (developer) =>
        Effect.gen(function* () {
          const found = yield* findWorkspace(developer, workspace);
          if (!found || !isSourceId(source)) return undefined;
          return yield* sourceTimeline(developer.authorize("sources.read", found.id), source);
        }),
      ),
    records: (workspace: string, source: string, positions: number[]) =>
      readOrExplain("records", (developer) =>
        Effect.gen(function* () {
          const found = yield* findWorkspace(developer, workspace);
          if (!found || !isSourceId(source)) return [];
          const permission = developer.authorize("sources.read", found.id);
          return yield* readRecordsAt(permission, source, opened(positions));
        }),
      ),
  };
}
