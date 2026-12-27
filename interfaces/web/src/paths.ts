import type { SessionSummary } from "../contract.ts";

const part = encodeURIComponent;

const sources = (workspace: string) => `/workspaces/${part(workspace)}/sources`;

const investigations = (workspace: string) => `/workspaces/${part(workspace)}/investigations`;

/** Where each page is, for links in the design system, which take a path. */
export const paths = {
  sources,
  source: (workspace: string, source: string) => `${sources(workspace)}/${source}`,
  sessions: (workspace: string) => `${sources(workspace)}/import`,
  review: (workspace: string, session: SessionSummary["id"]) =>
    `${sources(workspace)}/import/${part(session)}`,
  investigations,
  investigation: (workspace: string, id: string) => `${investigations(workspace)}/${id}`,
  /** Where a person asks, starting from what another Investigation asked, if any. */
  newInvestigation: (workspace: string, from?: string) =>
    `${investigations(workspace)}/new${from === undefined ? "" : `?from=${from}`}`,
  /** Counts the Investigation's Findings from 1. */
  finding: (workspace: string, id: string, finding: number) =>
    `${investigations(workspace)}/${id}/findings/${finding}`,
  /** Where a person checks what a change did to a Finding, starting from an earlier check, if any. */
  check: (
    workspace: string,
    { investigation, number }: { investigation: string; number: number },
    from?: string,
  ) =>
    `${investigations(workspace)}/${investigation}/findings/${number}/check${from === undefined ? "" : `?from=${from}`}`,
  /** One of a comparison's tabs. */
  tab: (workspace: string, id: string, tab: string) =>
    `${investigations(workspace)}/${id}?tab=${tab}`,
};

/** A page with a Record that it cites open. */
export const withEvidence = (
  path: string,
  { source, record }: { source: number; record: number },
) => `${path}${path.includes("?") ? "&" : "?"}source=${source}&record=${record}`;

/** The same page with another Record open. */
export const withRecord = (path: string, record: number, failed: boolean) =>
  `${path}?${failed ? "failed=true&" : ""}record=${record}`;
