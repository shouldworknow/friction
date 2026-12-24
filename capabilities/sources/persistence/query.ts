import { createDatabase } from "@friction/database";
import type { SourceId } from "../core/source.ts";
import type { DB } from "./database.d.ts";

// The generated types call every ID a string.
type Tables = {
  workspace_sources: Omit<DB["workspace_sources"], "id"> & { id: SourceId };
  source_records: Omit<DB["source_records"], "source_id"> & { source_id: SourceId };
};

export const db = createDatabase<Tables>();
export { query } from "@friction/database";
