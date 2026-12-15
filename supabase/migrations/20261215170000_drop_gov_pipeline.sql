-- ============================================================================
-- The old pipeline goes (#45): its Runs, Candidates, Mentions and Edits.
--
-- The Inventory (inventory_* tables, research_edits) replaces it. On prod the
-- rows were deleted beforehand by tooling/scripts/cutover/delete-researched-data.sql,
-- after a dump; locally they are test leftovers at most.
-- ============================================================================

DROP TABLE public.gov_pipeline_edits;
DROP TABLE public.gov_pipeline_mentions;
DROP TABLE public.gov_pipeline_candidates;
DROP TABLE public.gov_pipeline_runs;
