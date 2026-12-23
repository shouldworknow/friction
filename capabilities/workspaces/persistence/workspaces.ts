import { Effect } from "effect";
import { SqlClient } from "effect/sql";
import { db, query } from "./query.ts";

export function orderedWorkspaces() {
  return query(db.selectFrom("workspaces").selectAll().orderBy("name"));
}

export function findWorkspace(column: "name" | "id", value: string) {
  return query(db.selectFrom("workspaces").selectAll().where(column, "=", value));
}

export function insertWorkspace(name: string) {
  return query(
    db
      .insertInto("workspaces")
      .values({ name })
      .onConflict((conflict) => conflict.column("name").doNothing())
      .returningAll(),
  );
}

export function linkedWorkspace(projectKey: string) {
  return query(
    db
      .selectFrom("workspaces")
      .innerJoin("workspace_projects", "workspace_projects.workspace_id", "workspaces.id")
      .selectAll("workspaces")
      .where("project_key", "=", projectKey),
  );
}

export function associate(projectKey: string, workspaceId: string) {
  return query(
    db
      .insertInto("workspace_projects")
      .values({ project_key: projectKey, workspace_id: workspaceId })
      .onConflict((conflict) =>
        conflict.column("project_key").doUpdateSet({ workspace_id: workspaceId }),
      ),
  );
}

// A new project has no row to lock. Serialize initialization with other link changes.
export const serializeProjectLinks = Effect.gen(function* () {
  const client = yield* SqlClient.SqlClient;
  yield* client`LOCK TABLE workspace_projects IN SHARE ROW EXCLUSIVE MODE`;
});

export function lockProjectLink(projectKey: string) {
  return query(
    db
      .selectFrom("workspace_projects")
      .select("workspace_id")
      .where("project_key", "=", projectKey)
      .forShare(),
  );
}

export function lockWorkspaceRow(workspaceId: string, name?: string) {
  let selected = db.selectFrom("workspaces").select("id").where("id", "=", workspaceId);
  if (name !== undefined) selected = selected.where("name", "=", name);
  return query(selected.forUpdate());
}
