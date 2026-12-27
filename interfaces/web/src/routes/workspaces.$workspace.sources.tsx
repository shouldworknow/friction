import { createFileRoute, Outlet } from "@tanstack/react-router";
import { sourcesQuery } from "../sources/data.ts";
import { Sources } from "../sources/list.tsx";

export const Route = createFileRoute("/workspaces/$workspace/sources")({
  loader: ({ context, params }) => context.queryClient.query(sourcesQuery(params.workspace)),
  head: () => ({ meta: [{ title: "Sources | Friction" }] }),
  component: () => {
    const { workspace } = Route.useParams();
    return (
      <Sources workspace={workspace}>
        <Outlet />
      </Sources>
    );
  },
});
