import type { SessionSummary } from "../contract.ts";

const part = encodeURIComponent;

const sources = (workspace: string) => `/workspaces/${part(workspace)}/sources`;

/** Where each page is, for links in the design system, which take a path. */
export const paths = {
  sources,
  source: (workspace: string, source: string) => `${sources(workspace)}/${source}`,
  sessions: (workspace: string) => `${sources(workspace)}/import`,
  review: (workspace: string, session: SessionSummary["id"]) =>
    `${sources(workspace)}/import/${part(session)}`,
};

/** The same page with another Record open. */
export const withRecord = (path: string, record: number, failed: boolean) =>
  `${path}?${failed ? "failed=true&" : ""}record=${record}`;
