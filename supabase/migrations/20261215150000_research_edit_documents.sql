-- ============================================================================
-- RESEARCH: the Documents an Edit rests on (issue #44)
-- ============================================================================
-- An update or a status Edit changes a record the Inventory already made, so
-- it names the Documents that show the change: they are listed at approval,
-- and once the Edit is applied they become sources of the record
-- (gov_record_documents). No foreign key on an array: the store checks each
-- id when the Edit is proposed. Field meanings:
-- app/src/lib/db/schema/research.ts.
ALTER TABLE public.research_edits ADD COLUMN document_ids uuid[] DEFAULT '{}'::uuid[] NOT NULL;
