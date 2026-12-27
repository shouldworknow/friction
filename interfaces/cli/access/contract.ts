import {
  ClientName,
  CredentialNotRemoved,
  CredentialNotStored,
  mcpAuthorization,
} from "@friction/access/core";
import { Schema } from "effect";
import type { Contract } from "../contract.ts";
import {
  Workspace,
  WorkspaceFailure,
  WorkspaceSelection as selection,
} from "../workspaces/contract.ts";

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
const Headers = Schema.Struct({
  headers: Schema.Struct({
    Authorization: Schema.optionalKey(Schema.String.check(Schema.isPattern(mcpAuthorization))),
  }),
});

const inWorkspace = Schema.Struct({ selection });
const toClient = Schema.Struct({ client: ClientName, selection });
export const accessContract = {
  path: "/api/access",
  actions: {
    list: { request: inWorkspace, response: Report },
    grant: { request: toClient, response: Report },
    revoke: { request: toClient, response: Report },
    status: { request: toClient, response: Report },
    headers: { request: toClient, response: Headers },
  },
  failure: Schema.Union([...WorkspaceFailure.members, CredentialNotRemoved, CredentialNotStored]),
} satisfies Contract;
