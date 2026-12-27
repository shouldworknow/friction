import type { QueryClient } from "@tanstack/react-query";
import { createFileRoute, notFound } from "@tanstack/react-router";
import type { Investigation as Details } from "../../contract.ts";
import { investigationQuery } from "../investigations/data.ts";
import { citingInTab } from "../investigations/comparing.ts";
import { openedEvidence, type Opening, openingFrom } from "../investigations/evidence.ts";
import { Investigation } from "../investigations/investigation.tsx";
import { loadEvidence } from "../investigations/load-evidence.ts";
import { nameOf } from "../investigations/words.ts";

/** Has ready what a comparison shows first: the Finding that it checks, and the open evidence. */
async function loadComparison(
  queryClient: QueryClient,
  workspace: string,
  investigation: Details,
  opening: Opening & { tab?: string },
) {
  const { comparison } = investigation;
  if (!comparison) return;
  const { finding } = comparison;
  const open = openedEvidence(citingInTab(comparison, opening.tab), opening);
  await Promise.all([
    finding && queryClient.query(investigationQuery(workspace, finding.investigation)),
    loadEvidence(queryClient, workspace, investigation, open),
  ]);
}

export const Route = createFileRoute("/workspaces/$workspace/investigations_/$investigation")({
  validateSearch: (search: { [name: string]: unknown }): Opening & { tab?: string } => ({
    ...(typeof search["tab"] === "string" && { tab: search["tab"] }),
    ...openingFrom(search),
  }),
  loaderDeps: ({ search }) => search,
  loader: async ({ context: { queryClient }, params: { workspace, investigation }, deps }) => {
    const found = await queryClient.query(investigationQuery(workspace, investigation));
    if (!found) {
      notFound({ throw: true });
      return undefined;
    }
    await loadComparison(queryClient, workspace, found, deps).catch(() => undefined);
    return { name: nameOf(found) };
  },
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.name ?? "Investigation"} | Friction` }],
  }),
  component: () => {
    const { workspace, investigation } = Route.useParams();
    return <Investigation workspace={workspace} id={investigation} opening={Route.useSearch()} />;
  },
});
