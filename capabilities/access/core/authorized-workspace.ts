import type * as Brand from "effect/Brand";

/**
 * The ID of a Workspace that a permission covers. Only a permission check
 * returns one, so data scoped by it has been authorized.
 */
export type AuthorizedWorkspaceId = string & Brand.Brand<"AuthorizedWorkspaceId">;
