import { Shell, Skeleton } from "@friction/design-system";
import { createFileRoute } from "@tanstack/react-router";
import { reviewQuery } from "../import/data.ts";
import { ReviewSession } from "../import/review.tsx";
import { importTrail } from "../import/trail.ts";
import { Page } from "../page.tsx";
import { readingFrom } from "../sources/reading.ts";

export const Route = createFileRoute("/workspaces/$workspace/sources_/import_/$session")({
  validateSearch: readingFrom,
  loader: ({ context, params: { workspace, session } }) =>
    context.queryClient.query(reviewQuery(workspace, session)),
  head: () => ({ meta: [{ title: "Import a session | Friction" }] }),
  pendingComponent: () => {
    const { workspace } = Route.useParams();
    return (
      <Page workspace={workspace} above={importTrail(workspace)} name="Reading the session">
        <Shell.Main>
          <Skeleton label="Reading the session and hiding credentials" rows={6} />
        </Shell.Main>
      </Page>
    );
  },
  component: () => {
    const { workspace, session } = Route.useParams();
    return <ReviewSession workspace={workspace} session={session} reading={Route.useSearch()} />;
  },
});
