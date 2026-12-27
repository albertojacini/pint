-- The other names a record goes by ("Area B" for the low-emission zone),
-- written by the Inventory through Edits: `create` takes them from the
-- Candidate, an `update` adds one found later.
-- Field meaning: app/src/lib/db/schema/government.ts. Issue #95.
ALTER TABLE public."gov_provisions" ADD COLUMN "other_names" text[] DEFAULT '{}'::text[] NOT NULL;
ALTER TABLE public."gov_initiatives" ADD COLUMN "other_names" text[] DEFAULT '{}'::text[] NOT NULL;
