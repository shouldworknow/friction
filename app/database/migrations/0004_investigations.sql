SET LOCAL lock_timeout = '1s';
--> statement-breakpoint
SET LOCAL statement_timeout = '5s';
--> statement-breakpoint
CREATE TABLE "investigation_findings" (
	"investigation_id" text NOT NULL,
	"position" bigint NOT NULL,
	"finding" json NOT NULL,
	CONSTRAINT "investigation_findings_investigation_id_position_pk" PRIMARY KEY("investigation_id","position")
);
--> statement-breakpoint
ALTER TABLE "investigation_findings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "investigation_sources" (
	"investigation_id" text NOT NULL,
	"position" bigint NOT NULL,
	"source_id" text NOT NULL,
	"records" bigint NOT NULL,
	CONSTRAINT "investigation_sources_investigation_id_position_pk" PRIMARY KEY("investigation_id","position"),
	CONSTRAINT "investigation_sources_investigation_id_source_id_unique" UNIQUE("investigation_id","source_id")
);
--> statement-breakpoint
ALTER TABLE "investigation_sources" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "investigations" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"question" text,
	"analyst" text NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"ended_at" timestamp with time zone,
	"outcome" text,
	CONSTRAINT "investigations_outcome_when_ended" CHECK (("ended_at" is null) = ("outcome" is null))
);
--> statement-breakpoint
ALTER TABLE "investigations" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "investigation_findings" ADD CONSTRAINT "investigation_findings_investigation_id_investigations_id_fk" FOREIGN KEY ("investigation_id") REFERENCES "public"."investigations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "investigation_sources" ADD CONSTRAINT "investigation_sources_investigation_id_investigations_id_fk" FOREIGN KEY ("investigation_id") REFERENCES "public"."investigations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "investigations" ADD CONSTRAINT "investigations_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "investigations_workspace_id_started_at_index" ON "investigations" USING btree ("workspace_id","started_at");--> statement-breakpoint
CREATE POLICY "workspace" ON "investigation_findings" AS PERMISSIVE FOR ALL TO "friction_app" USING ("investigation_findings"."investigation_id" in (select "investigations"."id" from "investigations"));--> statement-breakpoint
CREATE POLICY "workspace" ON "investigation_sources" AS PERMISSIVE FOR ALL TO "friction_app" USING ("investigation_sources"."investigation_id" in (select "investigations"."id" from "investigations"));--> statement-breakpoint
CREATE POLICY "workspace" ON "investigations" AS PERMISSIVE FOR ALL TO "friction_app" USING ("investigations"."workspace_id" = (select current_setting('friction.workspace_id')::uuid));--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON "investigations" TO "friction_app";--> statement-breakpoint
GRANT UPDATE ("ended_at", "outcome") ON "investigations" TO "friction_app";--> statement-breakpoint
GRANT SELECT, INSERT ON "investigation_sources", "investigation_findings" TO "friction_app";
