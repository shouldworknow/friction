import { migrate } from "@friction/database/migrations";

// Existing installations record every applied migration in this ledger.
export const history = {
  table: "workspace_migrations",
  journal: import.meta.resolve("./migrations/meta/_journal.json"),
};

export const migrateDatabase = migrate(history);
