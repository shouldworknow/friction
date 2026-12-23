import { createDatabase } from "@friction/database";
import type { DB } from "./database.d.ts";

export const db = createDatabase<DB>();
export { query } from "@friction/database";
