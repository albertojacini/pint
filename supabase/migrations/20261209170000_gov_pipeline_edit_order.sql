-- Edits keep the order they were proposed in. The Edits of one batch share
-- created_at (one transaction), so a counter says which came first: review
-- lists them and apply writes them in that order.
-- Field meaning: app/src/lib/db/schema/gov-pipeline.ts.

ALTER TABLE public."gov_pipeline_edits"
  ADD COLUMN "seq" bigint GENERATED ALWAYS AS IDENTITY NOT NULL;
