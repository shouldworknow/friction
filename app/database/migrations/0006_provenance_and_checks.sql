SET LOCAL lock_timeout = '1s';
--> statement-breakpoint
SET LOCAL statement_timeout = '5s';
--> statement-breakpoint
ALTER TABLE "investigations" ADD COLUMN "model" text;--> statement-breakpoint
ALTER TABLE "investigations" ADD COLUMN "prompt_version" text;--> statement-breakpoint
ALTER TABLE "source_records" ADD COLUMN "imported_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "investigation_comparisons" ADD CONSTRAINT "investigation_comparisons_finding_whole" CHECK (("finding_investigation_id" is null) = ("finding_position" is null)) NOT VALID;--> statement-breakpoint
ALTER TABLE "investigation_comparisons" ADD CONSTRAINT "investigation_comparisons_baseline_removed_count" CHECK ("baseline_removed" >= 0) NOT VALID;--> statement-breakpoint
ALTER TABLE "investigation_findings" ADD CONSTRAINT "investigation_findings_position_positive" CHECK ("position" > 0) NOT VALID;--> statement-breakpoint
ALTER TABLE "investigation_findings" ADD CONSTRAINT "investigation_findings_effect_known" CHECK ("effect" in ('improvement', 'regression', 'unchanged', 'unclear')) NOT VALID;--> statement-breakpoint
ALTER TABLE "investigation_sources" ADD CONSTRAINT "investigation_sources_position_positive" CHECK ("position" > 0) NOT VALID;--> statement-breakpoint
ALTER TABLE "investigation_sources" ADD CONSTRAINT "investigation_sources_records_count" CHECK ("records" >= 0) NOT VALID;--> statement-breakpoint
ALTER TABLE "investigations" ADD CONSTRAINT "investigations_outcome_known" CHECK ("outcome" in ('finished', 'timedOut', 'cancelled', 'failed')) NOT VALID;--> statement-breakpoint
ALTER TABLE "workspace_sources" ADD CONSTRAINT "workspace_sources_external_id_lowercase" CHECK ("external_id" = lower("external_id")) NOT VALID;--> statement-breakpoint
ALTER POLICY "workspace" ON "investigation_comparisons" TO friction_app USING ("investigation_comparisons"."investigation_id" in (select "investigations"."id" from "investigations")) WITH CHECK ("investigation_comparisons"."investigation_id" in (select "investigations"."id" from "investigations") and ("investigation_comparisons"."finding_investigation_id" is null or "investigation_comparisons"."finding_investigation_id" in (select "investigations"."id" from "investigations")));
