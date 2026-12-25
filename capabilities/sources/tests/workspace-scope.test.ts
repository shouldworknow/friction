import { expect, test } from "vite-plus/test";
import { db } from "../persistence/query.ts";

test("a statement names a Workspace only by the ID a permission check returned", () => {
  const workspaceId = "0a6f6c1e-58c1-4f0e-9d5b-2f6f8c3f9a11";
  const sources = db.selectFrom("workspace_sources").select("id");

  // @ts-expect-error A Workspace's ID alone has not passed a permission check.
  const statement = sources.where("workspace_id", "=", workspaceId).compile();

  expect(statement.parameters).toEqual([workspaceId]);
});
