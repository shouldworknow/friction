import type { QueryClient } from "@tanstack/react-query";
import { createFileRoute, notFound } from "@tanstack/react-router";
import type { Finding as Found, Investigation } from "../../contract.ts";
import { investigationQuery, recordsQuery, sourceQuery } from "../data.ts";
import { momentOf, openedEvidence, type Opening, openingFrom } from "../investigations/evidence.ts";
import { Finding } from "../investigations/finding.tsx";
import { sourceAt } from "../investigations/words.ts";
import { recordsOf } from "../sources/opened.tsx";

/** Has the open evidence ready with the page. The pane says what went wrong if it can't. */
async function loadEvidence(
  queryClient: QueryClient,
  workspace: string,
  investigation: Investigation,
  finding: Found,
  opening: Opening,
) {
  const open = openedEvidence(finding, opening);
  if (!open) return;
  const id = sourceAt(investigation, open.source);
  const source = await queryClient.query(sourceQuery(workspace, id));
  const moment = source && momentOf(source, open);
  if (moment) await queryClient.query(recordsQuery(workspace, id, recordsOf(moment)));
}

export const Route = createFileRoute(
  "/workspaces/$workspace/investigations_/$investigation_/findings/$finding",
)({
  validateSearch: openingFrom,
  loaderDeps: ({ search }) => search,
  loader: async ({ context: { queryClient }, params, deps }) => {
    const { workspace, investigation: id } = params;
    const investigation = await queryClient.query(investigationQuery(workspace, id));
    const finding = investigation?.findings[Number(params.finding) - 1];
    if (!investigation || !finding) {
      notFound({ throw: true });
      return undefined;
    }
    await loadEvidence(queryClient, workspace, investigation, finding, deps).catch(() => undefined);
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
