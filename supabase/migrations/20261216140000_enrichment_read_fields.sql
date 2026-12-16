-- Enrichment's read fields (#56): the Documents a Pass collects for a Gap,
-- the Documents a composed value (a description) cites, and the outcome of a
-- Gap whose Documents state the value the record already has.
-- Field meanings: app/src/lib/db/schema/enrichment.ts.

-- A Document collected for a Gap: why the Pass fetched it. The Inventory's
-- counterpart is inventory_checklist_entry_documents.
CREATE TABLE public."enrichment_gap_documents" (
	"gap_id" uuid NOT NULL REFERENCES public."enrichment_gaps"("id") ON DELETE cascade,
	"document_id" uuid NOT NULL REFERENCES public."sou_documents"("id") ON DELETE cascade,
	"change" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	CONSTRAINT "enrichment_gap_documents_pkey" PRIMARY KEY ("gap_id", "document_id"),
	CONSTRAINT "enrichment_gap_documents_change_check" CHECK ("change" IN ('new', 'changed', 'unchanged'))
);
ALTER TABLE public."enrichment_gap_documents" ENABLE ROW LEVEL SECURITY;
CREATE INDEX "idx_enrichment_gap_documents_document_id" ON public."enrichment_gap_documents" ("document_id");

ALTER TABLE public."enrichment_gaps" ADD COLUMN "cited_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL;

ALTER TABLE public."enrichment_gaps" DROP CONSTRAINT "enrichment_gaps_outcome_check";
ALTER TABLE public."enrichment_gaps" ADD CONSTRAINT "enrichment_gaps_outcome_check"
	CHECK ("outcome" IN ('proposed', 'confirmed', 'not-found', 'no-fit', 'not-applicable', 'waiting'));
