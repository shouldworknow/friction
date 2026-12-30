SET LOCAL lock_timeout = '1s';
--> statement-breakpoint
-- Friction can't start until this finishes. It rewrites every saved Record, which took 14 seconds for 350 MB in a trial.
SET LOCAL statement_timeout = '30min';
--> statement-breakpoint
-- Squawk warns that the rewrite blocks other connections. An upgrade has none, because Friction serves nobody until
-- it is done. One statement rewrites the table once.
-- squawk-ignore-file adding-field-with-default
ALTER TABLE "source_records"
	ADD COLUMN "kind" text GENERATED ALWAYS AS (record->>'kind') STORED NOT NULL,
	ADD COLUMN "turn" bigint GENERATED ALWAYS AS ((record->>'turn')::bigint) STORED NOT NULL,
	ADD COLUMN "server" text GENERATED ALWAYS AS (record->>'server') STORED,
	ADD COLUMN "tool" text GENERATED ALWAYS AS (record->>'tool') STORED,
	ADD COLUMN "status" text GENERATED ALWAYS AS (record->>'status') STORED,
	ADD COLUMN "action_position" bigint GENERATED ALWAYS AS ((record->>'actionPosition')::bigint) STORED,
	ADD COLUMN "happened_at" text GENERATED ALWAYS AS (record->>'timestamp') STORED,
	ADD COLUMN "characters" bigint GENERATED ALWAYS AS (length(record::text)) STORED NOT NULL;
--> statement-breakpoint
-- A rewrite doesn't prompt PostgreSQL to learn about the new columns.
ANALYZE "source_records";
