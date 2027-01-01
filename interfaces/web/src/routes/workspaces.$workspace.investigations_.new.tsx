import { createFileRoute } from "@tanstack/react-router";
import { investigationQuery, investigationsQuery } from "../investigations/data.ts";
import { sourcesQuery } from "../sources/data.ts";
import { readable } from "../readable.ts";
import { NewInvestigation } from "../investigations/new.tsx";

export const Route = createFileRoute("/workspaces/$workspace/investigations_/new")({
  validateSearch: ({ from }: { [name: string]: unknown }) =>
    typeof from === "string" ? { from } : {},
  loaderDeps: ({ search }) => search,
  loader: async ({ context: { queryClient }, params: { workspace }, deps: { from } }) => {
    const [named] = await Promise.all([
      from === undefined ? null : queryClient.query(investigationQuery(workspace, from)),
      queryClient.query(sourcesQuery(workspace)),
      queryClient.query(investigationsQuery(workspace)),
    ]);
    const earlier = readable(named);
    if (!earlier) return {};
    const { analyst, sources } = earlier;
    // An address can name a comparison, which asked nothing.
    const question = earlier.kind === "question" ? earlier.question : null;
    return { from: { question, analyst, sources: sources.map(({ id }) => id) } };
  },
  head: () => ({ meta: [{ title: "New investigation | Friction" }] }),
  component: () => (
    <NewInvestigation
      // Another starting point is another form, or it would keep what was written before.
      key={Route.useSearch().from ?? ""}
      workspace={Route.useParams().workspace}
      from={Route.useLoaderData().from}
    />
  ),
});
