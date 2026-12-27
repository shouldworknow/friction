import { createFileRoute, notFound } from "@tanstack/react-router";
import { investigationQuery } from "../data.ts";
import { Investigation } from "../investigations/investigation.tsx";
import { questionOf } from "../investigations/words.ts";

export const Route = createFileRoute("/workspaces/$workspace/investigations_/$investigation")({
  loader: async ({ context: { queryClient }, params: { workspace, investigation } }) => {
    const found = await queryClient.query(investigationQuery(workspace, investigation));
    if (!found) {
      notFound({ throw: true });
      return undefined;
    }
    return { name: questionOf(found) };
  },
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.name ?? "Investigation"} | Friction` }],
  }),
  component: () => {
    const { workspace, investigation } = Route.useParams();
    return <Investigation workspace={workspace} id={investigation} />;
  },
});
