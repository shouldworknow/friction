SET LOCAL lock_timeout = '1s';
--> statement-breakpoint
SET LOCAL statement_timeout = '5s';
--> statement-breakpoint
CREATE TABLE "source_records" (
	"source_id" text NOT NULL,
	"position" bigint NOT NULL,
	"record" jsonb NOT NULL,
	"importer_version" text NOT NULL,
	"redaction_version" text NOT NULL,
	CONSTRAINT "source_records_source_id_position_pk" PRIMARY KEY("source_id","position"),
	CONSTRAINT "source_records_position_positive" CHECK ("position" > 0)
);
--> statement-breakpoint
CREATE TABLE "workspace_sources" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"type" text NOT NULL,
	"external_id" text NOT NULL,
	CONSTRAINT "workspace_sources_workspace_id_type_external_id_unique" UNIQUE("workspace_id","type","external_id")
);
--> statement-breakpoint
ALTER TABLE "source_records" ADD CONSTRAINT "source_records_source_id_workspace_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."workspace_sources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_sources" ADD CONSTRAINT "workspace_sources_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;