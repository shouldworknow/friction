import { lockGrantKeys } from "../persistence/grants.ts";

// Call in the transaction holding the Workspace FOR UPDATE to stabilize the whole set.
export function lockGrants(workspaceId: string) {
  return lockGrantKeys(workspaceId);
}
