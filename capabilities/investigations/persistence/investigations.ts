import type { AuthorizedWorkspaceId } from "@friction/access/core";
import type { AnalysisMethod, Difference, SessionFinding } from "@friction/analysis/core";
import { recordRefStart, type SourceId } from "@friction/sources/core";
import { Effect } from "effect";
import { type InferResult, sql, type RawBuilder } from "kysely";
import type {
  Comparison,
  FindingRef,
  InvestigationId,
  Outcome,
  QuestionInvestigation,
} from "../core/investigation.ts";
import { db, query } from "./query.ts";

/** An Investigation before its analyst starts. */
export type NewInvestigation =
  | Pick<QuestionInvestigation, "kind" | "id" | "question" | "analyst" | "sources">
  | (Pick<Comparison, "kind" | "id" | "change" | "analyst" | "sources" | "baselineRemoved"> & {
      readonly finding: FindingRef;
    });

export const createInvestigation = Effect.fn(function* (
  workspaceId: AuthorizedWorkspaceId,
  investigation: NewInvestigation,
  { startedAt, model, promptVersion }: AnalysisMethod & { readonly startedAt: Date },
) {
  const { kind, id, analyst, sources } = investigation;
  yield* query(
    db.insertInto("investigations").values({
      id,
      workspace_id: workspaceId,
      question: kind === "question" ? investigation.question : null,
      analyst,
      model,
      prompt_version: promptVersion,
      started_at: startedAt,
    }),
  );
  yield* query(
    db.insertInto("investigation_sources").values(
      sources.map((source, index) => ({
        investigation_id: id,
        position: index + 1,
        source_id: source.id,
        records: source.records,
        after_change: "afterChange" in source && source.afterChange,
      })),
    ),
  );
  if (kind === "question") return;
  const { change, finding, baselineRemoved } = investigation;
  yield* query(
    db.insertInto("investigation_comparisons").values({
      investigation_id: id,
      change,
      finding_investigation_id: finding.investigation,
      finding_position: finding.number,
      baseline_removed: baselineRemoved,
    }),
  );
});

export const endInvestigation = Effect.fn(function* (
  workspaceId: AuthorizedWorkspaceId,
  id: InvestigationId,
  outcome: Outcome,
  findings: readonly (SessionFinding | Difference)[],
) {
  yield* query(
    db
      .updateTable("investigations")
      .set({ outcome, ended_at: new Date() })
      .where("workspace_id", "=", workspaceId)
      .where("id", "=", id),
  );
  if (findings.length === 0) return;
  yield* query(
    db.insertInto("investigation_findings").values(
      findings.map((finding, index) => ({
        investigation_id: id,
        position: index + 1,
        finding: JSON.stringify(finding),
        effect: "effect" in finding ? finding.effect : null,
      })),
    ),
  );
});

const examined = (total: RawBuilder<unknown>) =>
  sql<number>`(select ${total}::int from investigation_sources where investigation_id = investigations.id)`;

const found = (which: RawBuilder<boolean>) =>
  sql<number>`(select count(*)::int from investigation_findings where investigation_id = investigations.id and ${which})`;

/** An Investigation with what a list shows of it. SQL counts, so that a list loads no Findings. */
function investigations(workspaceId: AuthorizedWorkspaceId) {
  return db
    .selectFrom("investigations")
    .where("workspace_id", "=", workspaceId)
    .select([
      "id",
      "question",
      "analyst",
      "outcome",
      "started_at as startedAt",
      examined(sql`count(*)`).as("sources"),
      examined(sql`coalesce(sum(records), 0)`).as("records"),
      found(sql`effect is null`).as("findings"),
      sql<
        string | null
      >`(select change from investigation_comparisons where investigation_id = investigations.id)`.as(
        "change",
      ),
      found(sql`effect = 'improvement'`).as("improvements"),
      found(sql`effect = 'regression'`).as("regressions"),
      found(sql`effect = 'unchanged'`).as("unchanged"),
      found(sql`effect = 'unclear'`).as("unclear"),
    ]);
}

export type Saved = InferResult<ReturnType<typeof investigations>>[number];

/** The Investigations of a Workspace, the one that started last first. */
export function savedInvestigations(workspaceId: AuthorizedWorkspaceId) {
  return query(investigations(workspaceId).orderBy("started_at", "desc").orderBy("id"));
}

/** An Investigation, or nothing when the Workspace doesn't have it. */
export const findInvestigation = Effect.fn(function* (
  workspaceId: AuthorizedWorkspaceId,
  id: InvestigationId,
) {
  const [investigation] = yield* query(investigations(workspaceId).where("id", "=", id));
  return investigation;
});

/** What a Comparison checks, or nothing for another Investigation. */
export function checked(id: InvestigationId) {
  return query(
    db
      .selectFrom("investigation_comparisons")
      .where("investigation_id", "=", id)
      .select((eb) => [
        "change",
        "finding_investigation_id as investigation",
        eb.cast<number | null>("finding_position", "integer").as("number"),
        eb.cast<number>("baseline_removed", "integer").as("baselineRemoved"),
      ]),
  );
}

/** The Comparisons that check a Finding of this Investigation, the one that started first first. */
export function comparisonsFrom(id: InvestigationId) {
  return query(
    db
      .selectFrom("investigation_comparisons")
      .innerJoin("investigations", "investigations.id", "investigation_id")
      .where("finding_investigation_id", "=", id)
      .orderBy("started_at")
      .orderBy("investigation_id")
      .select("investigation_id as id"),
  );
}

export function examinedSources(id: InvestigationId) {
  return query(
    db
      .selectFrom("investigation_sources")
      .where("investigation_id", "=", id)
      .orderBy("position")
      .select((eb) => [
        "source_id as id",
        eb.cast<number>("records", "integer").as("records"),
        "after_change as afterChange",
      ]),
  );
}

export function savedFindings(id: InvestigationId) {
  return query(
    db
      .selectFrom("investigation_findings")
      .where("investigation_id", "=", id)
      .orderBy("position")
      .select("finding"),
  );
}

/** The Findings that cite Records of a Source, with how many the Investigation of each holds. */
export function findingsCiting(workspaceId: AuthorizedWorkspaceId, source: SourceId) {
  return query(
    db
      .selectFrom("investigation_findings")
      .innerJoin("investigations", "investigations.id", "investigation_id")
      .where("workspace_id", "=", workspaceId)
      // Read as text, so that a Finding in a form this version doesn't know counts too.
      .where(sql<boolean>`strpos(finding::text, ${recordRefStart(source)}) > 0`)
      .orderBy("started_at", "desc")
      .orderBy("investigation_id")
      .orderBy("position")
      .select([
        "investigation_id as investigation",
        "finding",
        sql<number>`(select count(*)::int from investigation_findings where investigation_id = investigations.id)`.as(
          "together",
        ),
      ]),
  );
}

export function removeInvestigation(workspaceId: AuthorizedWorkspaceId, id: InvestigationId) {
  return query(
    db
      .deleteFrom("investigations")
      .where("workspace_id", "=", workspaceId)
      .where("id", "=", id)
      .returning("id"),
  );
}
