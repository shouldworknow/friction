import { defineSourceTables } from "@friction/sources/schema";
import { defineWorkspaceGrants } from "@friction/access/schema";
import { defineInvestigationTables } from "@friction/investigations/schema";
import { workspaces } from "@friction/workspaces/schema";

export * from "@friction/workspaces/schema";
export const workspaceGrants = defineWorkspaceGrants(workspaces.id);
export const { workspaceSources, sourceRecords } = defineSourceTables(workspaces.id);
export const {
  investigations,
  investigationSources,
  investigationFindings,
  investigationComparisons,
} = defineInvestigationTables(workspaces.id);
