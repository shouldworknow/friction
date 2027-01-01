import type { QueryClient } from "@tanstack/react-query";
import type { Investigation } from "../../contract.ts";
import { readable } from "../readable.ts";
import { recordsQuery, sourceQuery } from "../sources/data.ts";
import { recordsOf } from "../sources/opened.tsx";
import { momentOf } from "./evidence.ts";
import { type Cited, sourceAt } from "./words.ts";

/** Has the open evidence ready with the page. The pane says what went wrong if it can't. */
export async function loadEvidence(
  queryClient: QueryClient,
  workspace: string,
  investigation: Investigation,
  open: Cited | undefined,
) {
  if (!open) return;
  const id = sourceAt(investigation, open.source);
  const source = readable(await queryClient.query(sourceQuery(workspace, id)));
  const moment = source && momentOf(source, open);
  if (moment) await queryClient.query(recordsQuery(workspace, id, recordsOf(moment)));
}
