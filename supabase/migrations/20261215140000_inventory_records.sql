-- ============================================================================
-- INVENTORY: approved Candidates become shown records (issue #41)
-- ============================================================================
-- Field meanings: app/src/lib/db/schema/government.ts. Vocabulary:
-- GLOSSARY.md ("Provision", "Initiative", "Pipeline").

-- Status is recorded only when a Document read states it: a record can have
-- none, and none is assumed.
ALTER TABLE public.gov_provisions ALTER COLUMN status DROP NOT NULL, ALTER COLUMN status DROP DEFAULT;
ALTER TABLE public.gov_initiatives ALTER COLUMN status DROP NOT NULL, ALTER COLUMN status DROP DEFAULT;

-- announced: named by the Administration, before an act commits the Entity to it.
ALTER TABLE public.gov_initiatives DROP CONSTRAINT gov_initiatives_status_check;
ALTER TABLE public.gov_initiatives ADD CONSTRAINT gov_initiatives_status_check
  CHECK (status IN ('announced', 'planned', 'in_progress', 'delivered', 'dropped'));

-- An Initiative's own place in the tree of policy areas, and the day the
-- Administration first named its end state, when known.
ALTER TABLE public.gov_initiatives
  ADD COLUMN category_id uuid REFERENCES public.tax_categories(id) ON DELETE SET NULL,
  ADD COLUMN first_named_on date;
CREATE INDEX idx_gov_initiatives_category_id ON public.gov_initiatives (category_id);

-- The Documents a Provision or an Initiative was found in: evidence, written
-- directly by the Inventory's store, not through Edits. A product table: the
-- app reads it like gov_provisions (no row-level security).
CREATE TABLE public.gov_record_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  provision_id uuid REFERENCES public.gov_provisions(id) ON DELETE CASCADE,
  initiative_id uuid REFERENCES public.gov_initiatives(id) ON DELETE CASCADE,
  document_id uuid NOT NULL REFERENCES public.sou_documents(id) ON DELETE CASCADE,
  created_at timestamptz DEFAULT now() NOT NULL,
  -- One record per row: a Provision or an Initiative.
  CONSTRAINT gov_record_documents_one_record CHECK (num_nonnulls(provision_id, initiative_id) = 1)
);
CREATE UNIQUE INDEX gov_record_documents_provision_unique ON public.gov_record_documents (provision_id, document_id) WHERE provision_id IS NOT NULL;
CREATE UNIQUE INDEX gov_record_documents_initiative_unique ON public.gov_record_documents (initiative_id, document_id) WHERE initiative_id IS NOT NULL;
CREATE INDEX idx_gov_record_documents_document_id ON public.gov_record_documents (document_id);
