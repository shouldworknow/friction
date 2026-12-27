import { actingWorkspace, workspacePolicy } from "@friction/database/isolation";
import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  bigint,
  boolean,
  check,
  foreignKey,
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

type Investigations = ReturnType<typeof defineInvestigations>;

/** What ties a table to the Investigations, whose Workspace decides who sees its rows. */
function partOf(investigations: Investigations) {
  // The subquery sees only the acting Workspace's Investigations.
  const belongs = (investigationId: AnyPgColumn) =>
    workspacePolicy(
      sql`${investigationId} in (select ${investigations.id} from ${investigations})`,
    );
  const investigationId = () =>
    text("investigation_id")
      .notNull()
      .references(() => investigations.id, { onDelete: "cascade" });
  return { belongs, investigationId };
}

function defineFindings(investigations: Investigations) {
  const { belongs, investigationId } = partOf(investigations);
  return pgTable(
    "investigation_findings",
    {
      investigationId: investigationId(),
      position: bigint({ mode: "number" }).notNull(),
      // The analyst's words can hold characters that jsonb refuses.
      finding: json().notNull(),
      /** In a Comparison, which way it went. Counted here, because reading json as text can fail. */
      effect: text(),
    },
    (finding) => [
      primaryKey({ columns: [finding.investigationId, finding.position] }),
      belongs(finding.investigationId),
    ],
  );
}

function defineComparisons(
  investigations: Investigations,
  investigationFindings: ReturnType<typeof defineFindings>,
) {
  const { belongs, investigationId } = partOf(investigations);
  return pgTable(
    "investigation_comparisons",
    {
      investigationId: investigationId().primaryKey(),
      change: text().notNull(),
      /** The Finding it checks. A Comparison outlives the Investigation that found it. */
      findingInvestigationId: text("finding_investigation_id"),
      findingPosition: bigint("finding_position", { mode: "number" }),
      /** How many Sources of the Baseline had been removed before it started. */
      baselineRemoved: bigint("baseline_removed", { mode: "number" }).notNull(),
    },
    (comparison) => [
      foreignKey({
        name: "investigation_comparisons_finding_fk",
        columns: [comparison.findingInvestigationId, comparison.findingPosition],
        foreignColumns: [investigationFindings.investigationId, investigationFindings.position],
      }).onDelete("set null"),
      index("investigation_comparisons_finding_index").on(
        comparison.findingInvestigationId,
        comparison.findingPosition,
      ),
      belongs(comparison.investigationId),
    ],
  );
}

export function defineInvestigationTables(workspaceId: WorkspaceId) {
  const investigations = defineInvestigations(workspaceId);

  const { belongs, investigationId } = partOf(investigations);

  const investigationSources = pgTable(
    "investigation_sources",
    {
      investigationId: investigationId(),
      position: bigint({ mode: "number" }).notNull(),
      // Not a reference: Findings outlive the Sources they cite.
      sourceId: text("source_id").notNull(),
      records: bigint({ mode: "number" }).notNull(),
      /** In a Comparison, whether it comes from after the Change. The others are its Baseline. */
      afterChange: boolean("after_change").notNull().default(false),
    },
    (source) => [
      primaryKey({ columns: [source.investigationId, source.position] }),
      unique().on(source.investigationId, source.sourceId),
      belongs(source.investigationId),
    ],
  );

  const investigationFindings = defineFindings(investigations);
  const investigationComparisons = defineComparisons(investigations, investigationFindings);
  return {
    investigations,
    investigationSources,
    investigationFindings,
    investigationComparisons,
  };
}
