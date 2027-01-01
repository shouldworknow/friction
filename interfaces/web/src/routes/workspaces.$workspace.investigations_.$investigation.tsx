import type { QueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import type { Investigation as Details } from "../../contract.ts";
import { investigationQuery } from "../investigations/data.ts";
import { citingInTab } from "../investigations/comparing.ts";
import { openedEvidence, type Opening, openingFrom } from "../investigations/evidence.ts";
import { Investigation } from "../investigations/investigation.tsx";
import { loadEvidence } from "../investigations/load-evidence.ts";
import { nameOf } from "../investigations/words.ts";
import { found } from "../readable.ts";

/** Has ready what a comparison shows first: the Finding that it checks, and the open evidence. */
async function loadComparison(
  queryClient: QueryClient,
  workspace: string,
  investigation: Details,
  opening: Opening & { tab?: string },
) {
  if (investigation.kind !== "comparison") return;
  const { finding } = investigation;
  const open = openedEvidence(citingInTab(investigation, opening.tab), opening);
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
    const shown = found(await queryClient.query(investigationQuery(workspace, investigation)));
    if (!shown) return undefined;
    await loadComparison(queryClient, workspace, shown, deps).catch(() => undefined);
    return { name: nameOf(shown) };
  },
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.name ?? "Investigation"} | Friction` }],
  }),
  component: () => {
    const { workspace, investigation } = Route.useParams();
    return <Investigation workspace={workspace} id={investigation} opening={Route.useSearch()} />;
  },
});
