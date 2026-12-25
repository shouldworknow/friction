import {
  ClientName,
  CredentialNotRemoved,
  CredentialNotStored,
  mcpAuthorization,
} from "@friction/access/core";
import { Schema } from "effect";
import {
  Workspace,
  WorkspaceFailure,
  WorkspaceSelection as selection,
} from "../workspaces/contract.ts";

export const accessPath = "/api/access";

export const AccessRequest = Schema.Union([
  Schema.Struct({ action: Schema.Literal("list"), selection }),
  Schema.Struct({
    action: Schema.Literals(["grant", "revoke", "status", "headers"]),
    client: ClientName,
    selection,
  }),
]);
export type AccessRequest = typeof AccessRequest.Encoded;

export const Grant = Schema.Struct({
  client: ClientName,
  grantedAt: Schema.String,
  lastUsedAt: Schema.NullOr(Schema.String),
  credential: Schema.Literals(["ready", "missing", "invalid"]),
});
export const Report = Schema.Struct({
  workspace: Workspace,
  grants: Schema.Array(Grant),
  changed: Schema.Boolean,
});
export const Headers = Schema.Struct({
  headers: Schema.Struct({
    Authorization: Schema.optionalKey(Schema.String.check(Schema.isPattern(mcpAuthorization))),
  }),
});
export const AccessResponse = Schema.Union([Report, Headers]);
export const AccessFailure = Schema.Union([
  ...WorkspaceFailure.members,
  CredentialNotRemoved,
  CredentialNotStored,
]);
