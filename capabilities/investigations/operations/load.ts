import type { AuthorizedWorkspaceId } from "@friction/access/core";
import { Effect } from "effect";
import { findingsIn, resultIn } from "../core/discovered.ts";
import {
  type Comparison,
  type InvestigationId,
  type InvestigationSummary,
  progressOf,
  type QuestionInvestigation,
} from "../core/investigation.ts";
import {
  checked,
  examinedSources,
  findInvestigation,
  type Saved,
  savedFindings,
  savedInvestigations,
} from "../persistence/investigations.ts";
import { checkingSince } from "./under-way.ts";

type IsUnderWay = (id: InvestigationId) => boolean;

const aboutOf = ({ id, analyst, outcome, startedAt, records }: Saved, isUnderWay: IsUnderWay) => ({
  id,
  analyst,
  progress: progressOf(outcome, isUnderWay(id)),
  startedAt: startedAt.toISOString(),
  records,
});

/** What was saved of a Change makes an Investigation a Comparison, here and in `load`. */
export const loadSummaries = Effect.fn(function* (
  workspaceId: AuthorizedWorkspaceId,
  isUnderWay: IsUnderWay,
) {
  const rows = yield* savedInvestigations(workspaceId);
  return rows.map((row): InvestigationSummary => {
    const { sources, question, findings, change, improvements, regressions } = row;
    const about = { ...aboutOf(row, isUnderWay), sources };
    if (change === null) return { kind: "question", ...about, question, findings };
    const [unchanged, unclear] = [row.unchanged > 0, row.unclear > 0];
    return { kind: "comparison", ...about, change, improvements, regressions, unchanged, unclear };
  });
});

/** An Investigation in full, or nothing when the Workspace doesn't have it. */
export const load = Effect.fn(function* (
  workspaceId: AuthorizedWorkspaceId,
  isUnderWay: IsUnderWay,
  id: InvestigationId,
) {
  const row = yield* findInvestigation(workspaceId, id);
  if (!row) return undefined;
  const about = {
    ...aboutOf(row, isUnderWay),
    checkingSince: (yield* checkingSince(id))?.toISOString() ?? null,
  };
  const sources = yield* examinedSources(id);
  const found = (yield* savedFindings(id)).map(({ finding }) => finding);
  const [comparison] = yield* checked(id);

  if (!comparison) {
    return {
      kind: "question",
      ...about,
      question: row.question,
      sources: sources.map(({ id: source, records }) => ({ id: source, records })),
      findings: yield* Effect.fromResult(findingsIn(found)),
    } satisfies QuestionInvestigation;
  }
  const { change, investigation, number, baselineRemoved } = comparison;
  return {
    kind: "comparison",
    ...about,
    change,
    finding: investigation === null || number === null ? null : { investigation, number },
    sources,
    baselineRemoved,
    result: yield* Effect.fromResult(resultIn(found)),
  } satisfies Comparison;
});
