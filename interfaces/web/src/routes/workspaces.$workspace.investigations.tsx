import { createFileRoute } from "@tanstack/react-router";
import { investigationsQuery } from "../investigations/data.ts";
import { Investigations } from "../investigations/list.tsx";

export const Route = createFileRoute("/workspaces/$workspace/investigations")({
  loader: ({ context, params }) => context.queryClient.query(investigationsQuery(params.workspace)),
  head: () => ({ meta: [{ title: "Investigations | Friction" }] }),
  component: () => <Investigations workspace={Route.useParams().workspace} />,
});
