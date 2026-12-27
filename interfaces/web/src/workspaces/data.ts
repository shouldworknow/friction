import { queryOptions } from "@tanstack/react-query";
import { createServerFn } from "@tanstack/react-start";
import * as Schema from "effect/Schema";
import { from } from "../page-context.ts";

const { String, Struct, toStandardSchemaV1 } = Schema;

const loadWorkspaces = createServerFn().handler(({ context }) => from(context).workspaces());
export const createWorkspace = createServerFn({ method: "POST" })
  .validator(toStandardSchemaV1(Struct({ name: String })))
  .handler(({ context, data }) => from(context).createWorkspace(data.name));

export const workspacesQuery = queryOptions({
  queryKey: ["workspaces"],
  queryFn: () => loadWorkspaces(),
});
