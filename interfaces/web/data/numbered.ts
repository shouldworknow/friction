import { countsOf, type Difference as Differs } from "@friction/analysis/core";
import type {
  Comparison as SavedComparison,
  Investigation as Saved,
  QuestionInvestigation,
} from "@friction/investigations/core";
import { parseRecordRef } from "@friction/sources/core";
import type {
  Check,
  CitedSource,
  Claim,
  Difference,
  Investigation,
  SourceSummary,
} from "../contract.ts";

type Claims = QuestionInvestigation["findings"][number]["whatHappened"];
type Sources = Saved["sources"];

/** An Investigation as its pages show it: Claims cite its Sources by number, as people do. */
export function numbered(
  investigation: Saved,
  present: readonly SourceSummary[],
  checks: readonly SavedComparison[],
): Investigation {
  const { id, analyst, progress, startedAt } = investigation;
  const underWay = progress === "underWay" ? course(investigation) : null;
  const about = { id, analyst, progress, startedAt, underWay };
  const summarized = <Source extends { id: string }>(source: Source) => ({
    ...source,
    summary: present.find(({ id: found }) => found === source.id) ?? null,
  });
  if (investigation.kind === "question") {
    const { kind, question, sources, findings } = investigation;
    const claims = claimsCiting(sources);
    return {
      ...about,
      kind,
      question,
      sources: sources.map(summarized),
      findings: findings.map((finding) => ({
        ...finding,
        whatHappened: claims(finding.whatHappened),
        exceptions: claims(finding.exceptions),
      })),
      checks: checks.flatMap(checkOf),
    };
  }
  const { kind, change, finding, sources, baselineRemoved, result } = investigation;
  const differences = result ? [result.finding, ...result.others] : [];
  return {
    ...about,
    kind,
    change,
    finding,
    sources: sources.map(summarized),
    baselineRemoved,
    differences: differences.map(differenceIn(sources)),
  };
}

const claimsCiting =
  (sources: Sources) =>
  (made: Claims): Claim[] =>
    made.map(({ statement, evidence }) => ({ statement, cited: citedIn(sources, evidence) }));

function countsIn(sources: SavedComparison["sources"], difference: Differs) {
  const side = (after: boolean) =>
    sources.filter(({ afterChange }) => afterChange === after).map(({ id }) => id);
  return countsOf(difference, { before: side(false), after: side(true) });
}

const differenceIn =
  (sources: SavedComparison["sources"]) =>
  (difference: Differs): Difference => ({
    effect: difference.effect,
    title: difference.title,
    summary: difference.summary,
    situation: difference.situation,
    ...countsIn(sources, difference),
    sources: difference.sources.map(({ source, shown, note, evidence }) => ({
      source: sources.findIndex(({ id }) => id === source) + 1,
      shown,
      note,
      records: citedIn(sources, evidence).flatMap(({ records }) => records),
    })),
    whatHappened: claimsCiting(sources)(difference.whatHappened),
    wasItTheChange: {
      explanation: difference.wasItTheChange.explanation,
      cited: citedIn(sources, difference.wasItTheChange.evidence),
    },
    whatWouldSettleIt: "whatWouldSettleIt" in difference ? difference.whatWouldSettleIt : null,
  });

/** A Comparison from the point of view of the Finding that it checks. */
function checkOf(comparison: SavedComparison): Check[] {
  const { id, progress, startedAt, sources, change, finding, result } = comparison;
  if (!finding) return [];
  const difference = result && {
    effect: result.finding.effect,
    title: result.finding.title,
    ...countsIn(sources, result.finding),
  };
  return [{ id, finding: finding.number, change, progress, startedAt, difference }];
}

const secondsSince = (from: string, to = Date.now()) =>
  Math.max(0, Math.round((to - Date.parse(from)) / 1000));

// Counted here, because the browser's clock can differ.
function course({ startedAt, checkingSince }: Pick<Saved, "startedAt" | "checkingSince">) {
  if (checkingSince === null)
    return { lookingSeconds: secondsSince(startedAt), checkingSeconds: null };
  return {
    lookingSeconds: secondsSince(startedAt, Date.parse(checkingSince)),
    checkingSeconds: secondsSince(checkingSince),
  };
}

/** The Sources in the order that a Claim first cites them, each with its Records in order. */
function citedIn(sources: Sources, evidence: readonly string[]): CitedSource[] {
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
