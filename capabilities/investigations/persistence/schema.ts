import type { Difference } from "@friction/analysis/core";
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
import type { Outcome } from "../core/investigation.ts";

type WorkspaceId = AnyPgColumn<{ dataType: "string"; columnType: "PgUUID" }>;

const column = ({ name }: AnyPgColumn) => sql.identifier(name);

/** Takes an object, so that a value the type gains doesn't compile until it's listed. */
function oneOf<Value extends string>(of: AnyPgColumn, values: Record<Value, true>) {
  const listed = Object.keys(values).map((value) => `'${value}'`);
  return sql`${column(of)} in (${sql.raw(listed.join(", "))})`;
}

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
      /** How it was analyzed. Nothing for an Investigation from before Friction kept this. */
      model: text(),
      promptVersion: text("prompt_version"),
      startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
      endedAt: timestamp("ended_at", { withTimezone: true }),
      outcome: text(),
    },
    (investigation) => [
      index().on(investigation.workspaceId, investigation.startedAt),
      check(
        "investigations_outcome_when_ended",
        sql`(${column(investigation.endedAt)} is null) = (${column(investigation.outcome)} is null)`,
      ),
      check(
        "investigations_outcome_known",
        oneOf<Outcome>(investigation.outcome, {
          finished: true,
          timedOut: true,
          cancelled: true,
          failed: true,
        }),
      ),
      workspacePolicy(sql`${investigation.workspaceId} = ${actingWorkspace}`),
    ],
  );
}

type Investigations = ReturnType<typeof defineInvestigations>;

/** What ties a table to the Investigations, whose Workspace decides who sees its rows. */
function partOf(investigations: Investigations) {
  // The subquery sees only the acting Workspace's Investigations.
  const own = (investigationId: AnyPgColumn) =>
    sql`${investigationId} in (select ${investigations.id} from ${investigations})`;
  /** A row can also name another Investigation, which must be of the same Workspace. */
  const belongs = (investigationId: AnyPgColumn, named?: AnyPgColumn) =>
    workspacePolicy(
      own(investigationId),
      named && sql`${own(investigationId)} and (${named} is null or ${own(named)})`,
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
      check("investigation_findings_position_positive", sql`${column(finding.position)} > 0`),
      check(
        "investigation_findings_effect_known",
        oneOf<Difference["effect"]>(finding.effect, {
          improvement: true,
          regression: true,
          unchanged: true,
          unclear: true,
        }),
      ),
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
      check(
        "investigation_comparisons_finding_whole",
        sql`(${column(comparison.findingInvestigationId)} is null) = (${column(comparison.findingPosition)} is null)`,
      ),
      check(
        "investigation_comparisons_baseline_removed_count",
        sql`${column(comparison.baselineRemoved)} >= 0`,
      ),
      // A foreign key finds the Findings of every Workspace.
      belongs(comparison.investigationId, comparison.findingInvestigationId),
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
      check("investigation_sources_position_positive", sql`${column(source.position)} > 0`),
      check("investigation_sources_records_count", sql`${column(source.records)} >= 0`),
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
