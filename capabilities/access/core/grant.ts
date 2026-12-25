import * as Schema from "effect/Schema";

/** The name a developer gives a client that can hold a grant. */
export const ClientName = Schema.String.check(
  Schema.isPattern(/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,62}$/),
);

export type Grant = {
  readonly id: string;
  readonly workspaceId: string;
  readonly client: string;
  readonly grantedAt: string;
  readonly lastUsedAt: string | null;
};
