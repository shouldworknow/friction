import type { AuthorizedWorkspaceId } from "@friction/access/core";
import { SessionFindings, SessionsComparison } from "@friction/analysis/core";
import { Effect, Schema } from "effect";
import { UnreadableInvestigation } from "../core/errors.ts";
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
  investigations,
  type Saved,
  savedFindings,
} from "../persistence/investigations.ts";
import { query } from "../persistence/query.ts";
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
  id?: InvestigationId,
) {
  const all = investigations(workspaceId);
  const rows = yield* query(id === undefined ? all : all.where("id", "=", id));
  return rows.map((row): InvestigationSummary => {
    const { sources, question, findings, change, improvements, regressions } = row;
    const about = { ...aboutOf(row, isUnderWay), sources };
    if (change === null) return { kind: "question", ...about, question, findings };
    const [unchanged, unclear] = [row.unchanged > 0, row.unclear > 0];
    return { kind: "comparison", ...about, change, improvements, regressions, unchanged, unclear };
  });
});

// The cause would quote the Findings.
const readable = <A, E, R>(decoded: Effect.Effect<A, E, R>) =>
  Effect.mapError(decoded, () => new UnreadableInvestigation());

/** A Comparison saves the Finding's difference first, and what else differs after it. */
const resultIn = ([finding, ...others]: readonly unknown[]) =>
  finding === undefined
    ? Effect.succeed(null)
    : readable(Schema.decodeUnknownEffect(SessionsComparison)({ finding, others }));

/** An Investigation in full, or nothing when the Workspace doesn't have it. */
export const load = Effect.fn(function* (
  workspaceId: AuthorizedWorkspaceId,
  isUnderWay: IsUnderWay,
  id: InvestigationId,
) {
  const [row] = yield* query(investigations(workspaceId).where("id", "=", id));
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
      findings: yield* readable(Schema.decodeUnknownEffect(SessionFindings)(found)),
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
    result: yield* resultIn(found),
  } satisfies Comparison;
});
