import { Schema } from "effect";

const isIssueLookup = Schema.is(
  Schema.Struct({
    tool: Schema.Literal("get_issue"),
    arguments: Schema.Struct({ issueId: Schema.String }),
  }),
);

export function issueLookups(records: Schema.JsonObject) {
  const issues = new Map<string, string>();
  for (const [id, record] of Object.entries(records)) {
    if (isIssueLookup(record)) issues.set(id, record.arguments.issueId);
  }
  return issues;
}

type RunLookups = ReturnType<typeof reviewLookups>;

export function reviewLookups(
  run: { number: number; prefix: string },
  lookups: ReadonlyMap<string, string>,
  unfinishedIssues: readonly string[],
) {
  const ownLookups = [...lookups].filter(([id]) => id.startsWith(run.prefix));
  const issues = ownLookups.map(([, issue]) => issue);
  const opened = new Set(issues);

  return {
    ...run,
    lookupIds: ownLookups.map(([id]) => id),
    distinct: opened.size,
    repeated: [...opened].filter((issue) => issues.indexOf(issue) !== issues.lastIndexOf(issue)),
    skipped: unfinishedIssues.filter((issue) => !opened.has(issue)),
  };
}

type Investigation = {
  label: string;
  prefix: string;
  lookups: ReadonlyMap<string, string>;
  runs: readonly RunLookups[];
};

export type EvidenceGroup = ReturnType<typeof groupEvidence>;
export type RunEvidence = EvidenceGroup["runs"][number];

export function groupEvidence(investigation: Investigation, evidence: readonly string[]) {
  const { label, prefix, lookups } = investigation;
  const ids = evidence.filter((id) => id.startsWith(prefix));
  const cited = new Set(ids);

  const runs = investigation.runs.map((run) => ({
    ...run,
    ids: ids.filter((id) => id.startsWith(run.prefix)),
    citedLookups: run.lookupIds.filter((id) => cited.has(id)).length,
  }));

  return {
    label,
    ids,
    sharedIds: ids.filter((id) => !runs.some((run) => id.startsWith(run.prefix))),
    runs,
    lookups,
    citedLookups: runs.reduce((sum, run) => sum + run.citedLookups, 0),
  };
}
