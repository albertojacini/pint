-- The fields an Edit researched and leaves empty, each with the reason: no
-- page gives the value, or there is nothing to give (no bound on that side).
-- Without it a field with no source would be researched again on every run.
-- Field meaning: app/src/lib/db/schema/gov-pipeline.ts.

ALTER TABLE public."gov_pipeline_edits"
  ADD COLUMN "left_empty" jsonb DEFAULT '{}'::jsonb NOT NULL;
