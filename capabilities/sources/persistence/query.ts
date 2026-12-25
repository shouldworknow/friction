import type { AuthorizedWorkspaceId } from "@friction/access/core";
import { createDatabase } from "@friction/database";
import type { SourceId, SourceImport } from "../core/source.ts";
import type { DB } from "./database.d.ts";

// The generated types call every ID and Source type a string. A statement that names a
// Workspace only compiles with the ID a permission check returned.
type Tables = {
  workspace_sources: Omit<DB["workspace_sources"], "id" | "type" | "workspace_id"> & {
    id: SourceId;
    type: SourceImport["type"];
    workspace_id: AuthorizedWorkspaceId;
  };
  source_records: Omit<DB["source_records"], "source_id"> & { source_id: SourceId };
};

export const db = createDatabase<Tables>();
export { query } from "@friction/database";
