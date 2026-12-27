import { createFileRoute, redirect } from "@tanstack/react-router";
import { workspacesQuery } from "../workspaces/data.ts";
import { FirstWorkspace } from "../workspaces/first.tsx";

export const Route = createFileRoute("/")({
  loader: async ({ context }) => {
    const [workspace] = await context.queryClient.query(workspacesQuery);
    if (workspace)
      redirect({
        throw: true,
        to: "/workspaces/$workspace/sources",
        params: { workspace: workspace.name },
      });
  },
  component: FirstWorkspace,
});
