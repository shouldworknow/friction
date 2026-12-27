import { createFileRoute, notFound } from "@tanstack/react-router";
import { investigationQuery } from "../investigations/data.ts";
import { openedEvidence, openingFrom } from "../investigations/evidence.ts";
import { Finding } from "../investigations/finding.tsx";
import { loadEvidence } from "../investigations/load-evidence.ts";
import { findingAt } from "../investigations/words.ts";

export const Route = createFileRoute(
  "/workspaces/$workspace/investigations_/$investigation_/findings/$finding",
)({
  validateSearch: openingFrom,
  loaderDeps: ({ search }) => search,
  loader: async ({ context: { queryClient }, params, deps }) => {
    const { workspace, investigation: id } = params;
    const investigation = await queryClient.query(investigationQuery(workspace, id));
    const finding = findingAt(investigation, Number(params.finding));
    if (!investigation || !finding) {
      notFound({ throw: true });
      return undefined;
    }
    const open = openedEvidence(finding, deps);
    await loadEvidence(queryClient, workspace, investigation, open).catch(() => undefined);
    return { name: finding.title };
  },
  head: ({ loaderData }) => ({ meta: [{ title: `${loaderData?.name ?? "Finding"} | Friction` }] }),
  component: () => {
    const { workspace, investigation, finding } = Route.useParams();
    return (
      <Finding
        workspace={workspace}
        investigation={investigation}
        number={Number(finding)}
        opening={Route.useSearch()}
      />
    );
  },
});
