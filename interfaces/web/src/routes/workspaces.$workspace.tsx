import { createFileRoute, notFound, Outlet } from "@tanstack/react-router";
import { workspacesQuery } from "../workspaces/data.ts";

export const Route = createFileRoute("/workspaces/$workspace")({
  loader: async ({ context, params }) => {
    const workspaces = await context.queryClient.query(workspacesQuery);
    if (!workspaces.some(({ name }) => name === params.workspace)) notFound({ throw: true });
  },
  component: Outlet,
});
