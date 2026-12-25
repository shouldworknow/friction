SET LOCAL lock_timeout = '1s';
--> statement-breakpoint
SET LOCAL statement_timeout = '5s';
--> statement-breakpoint
-- Roles belong to the whole PostgreSQL server, so another database may have created it.
DO $$ BEGIN
	IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'friction_app') THEN
		CREATE ROLE "friction_app" LOGIN;
	END IF;
END $$;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "workspaces", "workspace_projects" TO "friction_app";
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "workspace_grants" TO "friction_app";
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON "workspace_sources" TO "friction_app";
--> statement-breakpoint
GRANT SELECT, INSERT ON "source_records" TO "friction_app";
--> statement-breakpoint
ALTER TABLE "source_records" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "workspace_grants" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "workspace_sources" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "workspace" ON "source_records" AS PERMISSIVE FOR ALL TO "friction_app" USING ("source_records"."source_id" in (select "workspace_sources"."id" from "workspace_sources"));--> statement-breakpoint
CREATE POLICY "workspace" ON "workspace_grants" AS PERMISSIVE FOR ALL TO "friction_app" USING ("workspace_grants"."workspace_id" = (select current_setting('friction.workspace_id')::uuid));--> statement-breakpoint
CREATE POLICY "credential" ON "workspace_grants" AS PERMISSIVE FOR SELECT TO "friction_app" USING ("workspace_grants"."token_hash" = (select current_setting('friction.token_hash', true)));--> statement-breakpoint
CREATE POLICY "workspace" ON "workspace_sources" AS PERMISSIVE FOR ALL TO "friction_app" USING ("workspace_sources"."workspace_id" = (select current_setting('friction.workspace_id')::uuid));