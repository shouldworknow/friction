import type { AuthorizedWorkspaceId } from "@friction/access/core";
import type { AnalystName, SessionFinding } from "@friction/analysis/core";
import type { SourceId } from "@friction/sources/core";
import { Effect } from "effect";
import { sql, type RawBuilder } from "kysely";
import type { InvestigationId, Outcome } from "../core/investigation.ts";
import { db, query } from "./query.ts";

type Started = {
  readonly id: InvestigationId;
  readonly question: string | null;
  readonly analyst: AnalystName;
  readonly startedAt: Date;
  readonly sources: readonly { readonly id: SourceId; readonly records: number }[];
};

export const createInvestigation = Effect.fn(function* (
  workspaceId: AuthorizedWorkspaceId,
  { id, question, analyst, startedAt, sources }: Started,
) {
  yield* query(
    db.insertInto("investigations").values({
      id,
      workspace_id: workspaceId,
      question,
      analyst,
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
      })),
    ),
  );
});

export const endInvestigation = Effect.fn(function* (
  workspaceId: AuthorizedWorkspaceId,
  id: InvestigationId,
  outcome: Outcome,
  findings: readonly SessionFinding[],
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
      })),
    ),
  );
});

const examined = (total: RawBuilder<unknown>) =>
  sql<number>`(select ${total}::int from investigation_sources where investigation_id = investigations.id)`;

/** The Investigations of a Workspace, the one that started last first. */
export function investigations(workspaceId: AuthorizedWorkspaceId) {
  return db
    .selectFrom("investigations")
    .where("workspace_id", "=", workspaceId)
    .orderBy("started_at", "desc")
    .orderBy("id")
    .select([
      "id",
      "question",
      "analyst",
      "outcome",
      "started_at as startedAt",
      examined(sql`count(*)`).as("sources"),
      examined(sql`coalesce(sum(records), 0)`).as("records"),
      sql<number>`(select count(*)::int from investigation_findings where investigation_id = investigations.id)`.as(
        "findings",
      ),
    ]);
}

export function examinedSources(id: InvestigationId) {
  return query(
    db
      .selectFrom("investigation_sources")
      .where("investigation_id", "=", id)
      .orderBy("position")
      .select((eb) => ["source_id as id", eb.cast<number>("records", "integer").as("records")]),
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
      .where(sql<boolean>`strpos(finding::text, ${`${source}.R`}) > 0`)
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
