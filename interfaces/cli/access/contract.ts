import { Schema } from "effect";
import { WorkspaceSelection as selection } from "../workspaces/contract.ts";

export const accessPath = "/api/access";
export const Client = Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,62}$/));

export const AccessRequest = Schema.Union([
  Schema.Struct({ action: Schema.Literal("list"), selection }),
  Schema.Struct({
    action: Schema.Literals(["grant", "revoke", "status", "headers"]),
    client: Client,
    selection,
  }),
]);
export type AccessRequest = typeof AccessRequest.Encoded;
