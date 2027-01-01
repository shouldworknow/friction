import { createFileRoute } from "@tanstack/react-router";
import { investigationQuery } from "../investigations/data.ts";
import { openedEvidence, openingFrom } from "../investigations/evidence.ts";
import { Finding } from "../investigations/finding.tsx";
import { loadEvidence } from "../investigations/load-evidence.ts";
import { findingAt } from "../investigations/words.ts";
import { found } from "../readable.ts";

export const Route = createFileRoute(
  "/workspaces/$workspace/investigations_/$investigation_/findings/$finding",
)({
  validateSearch: openingFrom,
  loaderDeps: ({ search }) => search,
  loader: async ({ context: { queryClient }, params, deps }) => {
    const { workspace, investigation: id } = params;
    const investigation = found(await queryClient.query(investigationQuery(workspace, id)));
    if (!investigation) return undefined;
    const finding = found(findingAt(investigation, Number(params.finding)));
    if (!finding) return undefined;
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
