/** What each kind of caller may do. Every permission check reads it, and nothing else decides. */
const policy = {
  /** The developer, in the whole installation. */
  developer: [
    "workspaces.create",
    "workspaces.initialize",
    "workspaces.list",
    "workspaces.resolve",
  ],
  /** The developer, in the Workspace where they're working. */
  workspaceDeveloper: [
    "access.bearer",
    "access.grant",
    "access.list",
    "access.revoke",
    "ingestion.importSession",
    "investigations.delete",
    "investigations.list",
    "investigations.read",
    "investigations.start",
    "investigations.stop",
    "sources.list",
    "sources.read",
    "sources.remove",
    "workspaces.link",
  ],
  /** An agent, in the Workspace that its grant names. */
  reader: ["sources.list", "sources.read"],
} as const;

export type Caller = keyof typeof policy;
export type ActionOf<C extends Caller> = (typeof policy)[C][number];

export function allows(caller: Caller, action: string) {
  const allowed: readonly string[] = policy[caller];
  return allowed.includes(action);
}
