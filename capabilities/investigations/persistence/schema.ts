import { actingWorkspace, workspacePolicy } from "@friction/database/isolation";
import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  bigint,
  check,
  index,
  json,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

type WorkspaceId = AnyPgColumn<{ dataType: "string"; columnType: "PgUUID" }>;

function defineInvestigations(workspaceId: WorkspaceId) {
  return pgTable(
    "investigations",
    {
      id: text().primaryKey(),
      workspaceId: uuid("workspace_id")
        .notNull()
        .references(() => workspaceId),
      question: text(),
      analyst: text().notNull(),
      startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
      endedAt: timestamp("ended_at", { withTimezone: true }),
      outcome: text(),
    },
    (investigation) => [
      index().on(investigation.workspaceId, investigation.startedAt),
      check(
        "investigations_outcome_when_ended",
        sql`(${sql.identifier(investigation.endedAt.name)} is null) = (${sql.identifier(investigation.outcome.name)} is null)`,
      ),
      workspacePolicy(sql`${investigation.workspaceId} = ${actingWorkspace}`),
    ],
  );
}

export function defineInvestigationTables(workspaceId: WorkspaceId) {
  const investigations = defineInvestigations(workspaceId);

  // The subquery sees only the acting Workspace's Investigations.
  const belongs = (investigationId: AnyPgColumn) =>
    workspacePolicy(
      sql`${investigationId} in (select ${investigations.id} from ${investigations})`,
    );
  const investigationId = () =>
    text("investigation_id")
      .notNull()
      .references(() => investigations.id, { onDelete: "cascade" });

  const investigationSources = pgTable(
    "investigation_sources",
    {
      investigationId: investigationId(),
      position: bigint({ mode: "number" }).notNull(),
      // Not a reference: Findings outlive the Sources they cite.
      sourceId: text("source_id").notNull(),
      records: bigint({ mode: "number" }).notNull(),
    },
    (source) => [
      primaryKey({ columns: [source.investigationId, source.position] }),
      unique().on(source.investigationId, source.sourceId),
      belongs(source.investigationId),
    ],
  );

  const investigationFindings = pgTable(
    "investigation_findings",
    {
      investigationId: investigationId(),
      position: bigint({ mode: "number" }).notNull(),
      // The analyst's words can hold characters that jsonb refuses.
      finding: json().notNull(),
    },
    (finding) => [
      primaryKey({ columns: [finding.investigationId, finding.position] }),
      belongs(finding.investigationId),
    ],
  );
  return { investigations, investigationSources, investigationFindings };
}
