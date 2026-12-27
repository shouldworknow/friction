import type { AuthorizedWorkspaceId } from "@friction/access/core";
import type { AnalystName, Difference } from "@friction/analysis/core";
import { createDatabase } from "@friction/database";
import type { SourceId } from "@friction/sources/core";
import type { InvestigationId, Outcome } from "../core/investigation.ts";
import type { DB } from "./database.d.ts";

// The generated types call every ID a string. A statement that names a Workspace only compiles
// with the ID a permission check returned.
type Tables = {
  investigations: Omit<DB["investigations"], "id" | "workspace_id" | "analyst" | "outcome"> & {
    id: InvestigationId;
    workspace_id: AuthorizedWorkspaceId;
    analyst: AnalystName;
    outcome: Outcome | null;
  };
  investigation_sources: Omit<DB["investigation_sources"], "investigation_id" | "source_id"> & {
    investigation_id: InvestigationId;
    source_id: SourceId;
  };
  investigation_comparisons: Omit<
    DB["investigation_comparisons"],
    "investigation_id" | "finding_investigation_id"
  > & {
    investigation_id: InvestigationId;
    finding_investigation_id: InvestigationId | null;
  };
  investigation_findings: Omit<DB["investigation_findings"], "investigation_id" | "effect"> & {
    investigation_id: InvestigationId;
    effect: Difference["effect"] | null;
  };
};

export const db = createDatabase<Tables>();
export { query } from "@friction/database";
