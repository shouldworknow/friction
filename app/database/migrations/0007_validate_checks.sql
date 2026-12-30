SET LOCAL lock_timeout = '1s';
--> statement-breakpoint
SET LOCAL statement_timeout = '5s';
--> statement-breakpoint
-- No version of Friction has saved a row that breaks these.
ALTER TABLE "investigation_comparisons" VALIDATE CONSTRAINT "investigation_comparisons_finding_whole";--> statement-breakpoint
ALTER TABLE "investigation_comparisons" VALIDATE CONSTRAINT "investigation_comparisons_baseline_removed_count";--> statement-breakpoint
ALTER TABLE "investigation_findings" VALIDATE CONSTRAINT "investigation_findings_position_positive";--> statement-breakpoint
ALTER TABLE "investigation_findings" VALIDATE CONSTRAINT "investigation_findings_effect_known";--> statement-breakpoint
ALTER TABLE "investigation_sources" VALIDATE CONSTRAINT "investigation_sources_position_positive";--> statement-breakpoint
ALTER TABLE "investigation_sources" VALIDATE CONSTRAINT "investigation_sources_records_count";--> statement-breakpoint
ALTER TABLE "investigations" VALIDATE CONSTRAINT "investigations_outcome_known";--> statement-breakpoint
ALTER TABLE "workspace_sources" VALIDATE CONSTRAINT "workspace_sources_external_id_lowercase";
