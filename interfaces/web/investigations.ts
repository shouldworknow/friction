import type { Investigation as Saved } from "@friction/investigations/core";
import { parseRecordRef } from "@friction/sources/core";
import type { CitedSource, Claim, Investigation, SourceSummary } from "./contract.ts";

type Claims = Saved["findings"][number]["whatHappened"];

/** An Investigation as its pages show it: Claims cite its Sources by number, as people do. */
export function numbered(
  { sources, findings, ...investigation }: Saved,
  present: readonly SourceSummary[],
): Investigation {
  const claims = (made: Claims): Claim[] =>
    made.map(({ statement, evidence }) => ({ statement, cited: citedIn(sources, evidence) }));
  return {
    id: investigation.id,
    question: investigation.question,
    analyst: investigation.analyst,
    progress: investigation.progress,
    startedAt: investigation.startedAt,
    sources: sources.map(({ id }) => ({
      id,
      summary: present.find((source) => source.id === id) ?? null,
    })),
    findings: findings.map((finding) => ({
      ...finding,
      whatHappened: claims(finding.whatHappened),
      exceptions: claims(finding.exceptions),
    })),
  };
}

/** The Sources in the order that a Claim first cites them, each with its Records in order. */
function citedIn(sources: Saved["sources"], evidence: readonly string[]): CitedSource[] {
  const cited = new Map<number, Set<number>>();
  for (const ref of evidence) {
    const record = parseRecordRef(ref);
    const source = sources.findIndex(({ id }) => id === record?.id) + 1;
    if (!record || source === 0) continue;
    cited.set(source, (cited.get(source) ?? new Set()).add(record.position));
  }
  return [...cited].map(([source, records]) => ({
    source,
    records: [...records].toSorted((a, b) => a - b),
  }));
}
