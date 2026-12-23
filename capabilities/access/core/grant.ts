export type Grant = {
  readonly id: string;
  workspaceId: string;
  client: string;
  grantedAt: string;
  lastUsedAt: string | null;
};
