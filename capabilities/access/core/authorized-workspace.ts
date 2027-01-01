import type * as Brand from "effect/Brand";

/**
 * The ID of a Workspace where a caller may do what they asked. Only a permission
 * check returns one, so data scoped by it has been authorized.
 */
export type AuthorizedWorkspaceId = string & Brand.Brand<"AuthorizedWorkspaceId">;
