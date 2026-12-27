import {
  InvalidWorkspaceName,
  ProjectUnlinked,
  WorkspaceNameTaken,
  WorkspaceUnknown,
} from "@friction/workspaces/core";
import { Schema } from "effect";
import type { Contract } from "../contract.ts";

const projectKey = Schema.String.check(Schema.isPattern(/^[a-f0-9]{64}$/));
const name = Schema.String;
export const WorkspaceSelection = Schema.Union([
  Schema.Struct({ type: Schema.tagDefaultOmit("project"), projectKey }),
  Schema.Struct({ type: Schema.tagDefaultOmit("name"), name: Schema.NonEmptyString }),
]);
export type WorkspaceSelection = typeof WorkspaceSelection.Encoded;

export const Workspace = Schema.Struct({
  id: Schema.String.check(Schema.isUUID()),
  name,
});
export const Workspaces = Schema.Array(Workspace);
export const WorkspaceFailure = Schema.Union([
  InvalidWorkspaceName,
  ProjectUnlinked,
  WorkspaceNameTaken,
  WorkspaceUnknown,
]);

const project = Schema.Struct({ projectKey, name });
export const workspacesContract = {
  path: "/api/workspaces",
  actions: {
    list: { request: Schema.Struct({}), response: Workspaces },
    create: { request: Schema.Struct({ name }), response: Workspace },
    initialize: { request: project, response: Workspace },
    link: { request: project, response: Workspace },
    resolve: { request: Schema.Struct({ projectKey }), response: Workspace },
    select: { request: Schema.Struct({ name }), response: Workspace },
  },
  failure: WorkspaceFailure,
} satisfies Contract;
