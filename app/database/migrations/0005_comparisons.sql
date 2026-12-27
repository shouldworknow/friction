SET LOCAL lock_timeout = '1s';
--> statement-breakpoint
SET LOCAL statement_timeout = '5s';
--> statement-breakpoint
CREATE TABLE "investigation_comparisons" (
	"investigation_id" text PRIMARY KEY NOT NULL,
	"change" text NOT NULL,
	"finding_investigation_id" text,
	"finding_position" bigint,
	"baseline_removed" bigint NOT NULL
);
--> statement-breakpoint
ALTER TABLE "investigation_comparisons" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "investigation_findings" ADD COLUMN "effect" text;--> statement-breakpoint
ALTER TABLE "investigation_sources" ADD COLUMN "after_change" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "investigation_comparisons" ADD CONSTRAINT "investigation_comparisons_investigation_id_investigations_id_fk" FOREIGN KEY ("investigation_id") REFERENCES "public"."investigations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "investigation_comparisons" ADD CONSTRAINT "investigation_comparisons_finding_fk" FOREIGN KEY ("finding_investigation_id","finding_position") REFERENCES "public"."investigation_findings"("investigation_id","position") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "investigation_comparisons_finding_index" ON "investigation_comparisons" USING btree ("finding_investigation_id","finding_position");--> statement-breakpoint
CREATE POLICY "workspace" ON "investigation_comparisons" AS PERMISSIVE FOR ALL TO "friction_app" USING ("investigation_comparisons"."investigation_id" in (select "investigations"."id" from "investigations"));--> statement-breakpoint
GRANT SELECT, INSERT ON "investigation_comparisons" TO "friction_app";
