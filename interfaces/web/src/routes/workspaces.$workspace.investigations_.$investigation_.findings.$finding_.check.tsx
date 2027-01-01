import { createFileRoute } from "@tanstack/react-router";
import { investigationQuery, investigationsQuery } from "../investigations/data.ts";
import { sourcesQuery } from "../sources/data.ts";
import { readable } from "../readable.ts";
import { Check } from "../investigations/check.tsx";

export const Route = createFileRoute(
  "/workspaces/$workspace/investigations_/$investigation_/findings/$finding_/check",
)({
  validateSearch: ({ from }: { [name: string]: unknown }) =>
    typeof from === "string" ? { from } : {},
  loaderDeps: ({ search }) => search,
  loader: async ({ context: { queryClient }, params, deps: { from } }) => {
    const { workspace, investigation } = params;
    const [earlier] = await Promise.all([
      from === undefined ? null : queryClient.query(investigationQuery(workspace, from)),
      queryClient.query(investigationQuery(workspace, investigation)),
      queryClient.query(sourcesQuery(workspace)),
      queryClient.query(investigationsQuery(workspace)),
    ]);
    const start = readable(earlier);
    return start ? { from: start } : {};
  },
  head: () => ({ meta: [{ title: "Check a change | Friction" }] }),
  component: () => {
    const { workspace, investigation, finding } = Route.useParams();
    return (
      <Check
        // Another starting point is another form, or it would keep what was written before.
        key={Route.useSearch().from ?? ""}
        workspace={workspace}
        investigation={investigation}
        number={Number(finding)}
        from={Route.useLoaderData().from}
      />
    );
  },
});
