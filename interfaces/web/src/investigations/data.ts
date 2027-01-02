import { AnalystName } from "@friction/analysis/core";
import { queryOptions } from "@tanstack/react-query";
import { createServerFn } from "@tanstack/react-start";
import * as Schema from "effect/Schema";
import { from } from "../page-context.ts";
import { readable } from "../readable.ts";

const { Int, String, Struct, toStandardSchemaV1 } = Schema;

const loadInvestigations = createServerFn()
  .validator(toStandardSchemaV1(Struct({ workspace: String })))
  .handler(
    async ({ context, data }) => (await from(context).investigations(data.workspace)) ?? null,
  );
const oneInvestigation = toStandardSchemaV1(Struct({ workspace: String, investigation: String }));
const loadInvestigation = createServerFn()
  .validator(oneInvestigation)
  .handler(
    async ({ context, data }) =>
      (await from(context).investigation(data.workspace, data.investigation)) ?? null,
  );
const asked = {
  question: Schema.NullOr(String),
  sources: Schema.mutable(Schema.Array(String)),
  analyst: AnalystName,
};
export const startInvestigation = createServerFn({ method: "POST" })
  .validator(toStandardSchemaV1(Struct({ workspace: String, ...asked })))
  .handler(({ context, data: { workspace, ...given } }) =>
    from(context).startInvestigation(workspace, given),
  );
export const startComparison = createServerFn({ method: "POST" })
  .validator(
    toStandardSchemaV1(
      Struct({
        workspace: String,
        investigation: String,
        finding: Int,
        change: String,
        after: Schema.mutable(Schema.Array(String)),
        analyst: asked.analyst,
      }),
    ),
  )
  .handler(({ context, data: { workspace, ...given } }) =>
    from(context).startComparison(workspace, given),
  );
export const stopInvestigation = createServerFn({ method: "POST" })
  .validator(oneInvestigation)
  .handler(({ context, data }) =>
    from(context).stopInvestigation(data.workspace, data.investigation),
  );
export const deleteInvestigation = createServerFn({ method: "POST" })
  .validator(oneInvestigation)
  .handler(({ context, data }) =>
    from(context).deleteInvestigation(data.workspace, data.investigation),
  );

// Someone waits for how an analysis ends, so look again while one is under way.
const soon = 2000;

export const investigationsQuery = (workspace: string) =>
  queryOptions({
    queryKey: ["investigations", workspace],
    queryFn: () => loadInvestigations({ data: { workspace } }),
    refetchInterval: ({ state: { data } }) =>
      data?.some(({ progress }) => progress === "underWay") === true && soon,
  });

export const investigationQuery = (workspace: string, investigation: string) =>
  queryOptions({
    queryKey: ["investigation", workspace, investigation],
    queryFn: () => loadInvestigation({ data: { workspace, investigation } }),
    refetchInterval: ({ state }) => {
      const shown = readable(state.data);
      const checks = shown?.kind === "question" ? shown.checks : [];
      return [shown, ...checks].some((one) => one?.progress === "underWay") && soon;
    },
  });
