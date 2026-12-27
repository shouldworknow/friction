import { createFileRoute, notFound } from "@tanstack/react-router";
import { recordsQuery, sourceQuery } from "../sources/data.ts";
import { recordsOf } from "../sources/opened.tsx";
import { openedMoment, readingFrom } from "../sources/reading.ts";
import { Source } from "../sources/source.tsx";
import { sourceName } from "../sources/words.ts";

export const Route = createFileRoute("/workspaces/$workspace/sources_/$source")({
  validateSearch: readingFrom,
  loaderDeps: ({ search: { record } }) => ({ record }),
  loader: async ({ context: { queryClient }, params: { workspace, source }, deps }) => {
    const found = await queryClient.query(sourceQuery(workspace, source));
    if (!found) {
      notFound({ throw: true });
      return undefined;
    }
    const opened = openedMoment(
      found.moments,
      deps.record === undefined ? {} : { record: deps.record },
    );
    if (opened)
      await queryClient
        .query(recordsQuery(workspace, source, recordsOf(opened)))
        .catch(() => undefined);
    return { name: sourceName(found) };
  },
  head: ({ loaderData }) => ({ meta: [{ title: `${loaderData?.name ?? "Source"} | Friction` }] }),
  component: () => {
    const { workspace, source } = Route.useParams();
    return <Source workspace={workspace} id={source} reading={Route.useSearch()} />;
  },
});
