import {
  InvalidWorkspaceName,
  ProjectUnlinked,
  WorkspaceNameTaken,
  WorkspaceUnknown,
} from "@friction/workspaces/core";
import { Schema } from "effect";

const projectKey = Schema.String.check(Schema.isPattern(/^[a-f0-9]{64}$/));
const name = Schema.String;
export const WorkspaceSelection = Schema.Union([
  Schema.Struct({ type: Schema.tagDefaultOmit("project"), projectKey }),
  Schema.Struct({ type: Schema.tagDefaultOmit("name"), name: Schema.NonEmptyString }),
]);

export const Operation = Schema.Union([
  Schema.Struct({ action: Schema.Literal("list") }),
  Schema.Struct({ action: Schema.Literal("create"), name }),
  Schema.Struct({ action: Schema.Literal("initialize"), projectKey, name }),
  Schema.Struct({ action: Schema.Literal("link"), projectKey, name }),
  Schema.Struct({ action: Schema.Literal("resolve"), projectKey }),
  Schema.Struct({ action: Schema.Literal("select"), name }),
]);
export type Operation = typeof Operation.Type;

export const Workspace = Schema.Struct({
  id: Schema.String.check(Schema.isUUID()),
  name,
});
export const Workspaces = Schema.Array(Workspace);
export const WorkspacesResponse = Schema.Union([Workspace, Workspaces]);
export const WorkspaceFailure = Schema.Union([
  InvalidWorkspaceName,
  ProjectUnlinked,
  WorkspaceNameTaken,
  WorkspaceUnknown,
]);
export const path = "/api/workspaces";
