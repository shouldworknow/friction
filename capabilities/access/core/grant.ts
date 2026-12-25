export type Grant = {
  readonly id: string;
  readonly workspaceId: string;
  readonly client: string;
  readonly grantedAt: string;
  readonly lastUsedAt: string | null;
};
