-- A Candidate records the Candidate it sits under, by key, so that the
-- Provision created from it keeps its parent.
-- Field meaning: app/src/lib/db/schema/gov-pipeline.ts.

ALTER TABLE public."gov_pipeline_candidates" ADD COLUMN "parent_key" text;
