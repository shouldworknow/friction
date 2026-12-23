import { pgTable, text, uuid } from "drizzle-orm/pg-core";

export const workspaces = pgTable("workspaces", {
  id: uuid().primaryKey().defaultRandom(),
  name: text().notNull().unique(),
});

export const workspaceProjects = pgTable("workspace_projects", {
  projectKey: text("project_key").primaryKey(),
  workspaceId: uuid("workspace_id")
    .notNull()
    .references(() => workspaces.id),
});
