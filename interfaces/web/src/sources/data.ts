import { queryOptions } from "@tanstack/react-query";
import { createServerFn } from "@tanstack/react-start";
import * as Schema from "effect/Schema";
import type { Problem, RecordContent } from "../../contract.ts";
import { from } from "../page-context.ts";
import { problemIn } from "../readable.ts";

const { Int, String, Struct, toStandardSchemaV1 } = Schema;

const loadSources = createServerFn()
  .validator(toStandardSchemaV1(Struct({ workspace: String })))
  .handler(async ({ context, data }) => (await from(context).sources(data.workspace)) ?? null);
const loadSource = createServerFn()
  .validator(toStandardSchemaV1(Struct({ workspace: String, source: String })))
  .handler(
    async ({ context, data }) => (await from(context).source(data.workspace, data.source)) ?? null,
  );
const loadRecords = createServerFn()
  .validator(
    toStandardSchemaV1(
      Struct({ workspace: String, source: String, positions: Schema.mutable(Schema.Array(Int)) }),
    ),
  )
  .handler(({ context, data }) =>
    from(context).records(data.workspace, data.source, data.positions),
  );

export const sourcesQuery = (workspace: string) =>
  queryOptions({
    queryKey: ["sources", workspace],
    queryFn: () => loadSources({ data: { workspace } }),
  });

export const sourceQuery = (workspace: string, source: string) =>
  queryOptions({
    queryKey: ["source", workspace, source],
    queryFn: () => loadSource({ data: { workspace, source } }),
  });

export const recordsQuery = (workspace: string, source: string, wanted: number[]) =>
  queryOptions({
    queryKey: ["records", workspace, source, ...wanted],
    queryFn: async (): Promise<RecordContent[] | Problem> =>
      loadRecords({ data: { workspace, source, positions: wanted } }),
    // A saved Record never changes. One that couldn't be read is worth another try.
    staleTime: ({ state: { data } }) =>
      problemIn(data) === undefined ? Number.POSITIVE_INFINITY : 1000,
  });
