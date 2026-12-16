-- Staging tables of the Enrichment pipeline (Passes, Gaps, a log), the link
-- from an Edit to the Pass and Gap it came from, and the Provision icon.
-- Vocabulary: GLOSSARY.md, "Pipeline". Field meanings:
-- app/src/lib/db/schema/enrichment.ts. Design: issues #60 and #55.
-- RLS is on with no policy: app users (anon, authenticated) get nothing; the
-- scripts in tooling/scripts/ connect as the database owner.

CREATE TABLE public."enrichment_passes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entity_id" uuid NOT NULL REFERENCES public."gov_entities"("id") ON DELETE cascade,
	"category_id" uuid NOT NULL REFERENCES public."tax_categories"("id") ON DELETE restrict,
	"started_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"approved_by" text,
	"approved_at" timestamp with time zone
);
ALTER TABLE public."enrichment_passes" ENABLE ROW LEVEL SECURITY;
-- At most one open Pass per Entity and root Category.
CREATE UNIQUE INDEX "enrichment_passes_one_open" ON public."enrichment_passes" ("entity_id", "category_id") WHERE "approved_at" IS NULL;

CREATE TABLE public."enrichment_gaps" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pass_id" uuid NOT NULL REFERENCES public."enrichment_passes"("id") ON DELETE cascade,
	"record_table" text NOT NULL,
	"record_id" uuid NOT NULL,
	"field" text NOT NULL,
	"outcome" text,
	"reason" text,
	"waiting_for" text,
	"waiting_on" text,
	"value" jsonb,
	"quote" text,
	"document_id" uuid REFERENCES public."sou_documents"("id") ON DELETE set null,
	"consulted_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"superseded" jsonb,
	"basis" jsonb,
	-- clock_timestamp: Gaps made in one transaction keep their order.
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "enrichment_gaps_pass_record_field_unique" UNIQUE ("pass_id", "record_table", "record_id", "field"),
	CONSTRAINT "enrichment_gaps_record_table_check" CHECK ("record_table" IN ('gov_provisions', 'gov_initiatives')),
	CONSTRAINT "enrichment_gaps_outcome_check" CHECK ("outcome" IN ('proposed', 'not-found', 'no-fit', 'not-applicable', 'waiting')),
	CONSTRAINT "enrichment_gaps_waiting_for_check" CHECK ("waiting_for" IN ('document', 'answer')),
	CONSTRAINT "enrichment_gaps_waiting" CHECK (("outcome" = 'waiting') = ("waiting_for" IS NOT NULL))
);
ALTER TABLE public."enrichment_gaps" ENABLE ROW LEVEL SECURITY;
CREATE INDEX "idx_enrichment_gaps_record" ON public."enrichment_gaps" ("record_table", "record_id");

CREATE TABLE public."enrichment_pass_log" (
	"seq" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
	"pass_id" uuid NOT NULL REFERENCES public."enrichment_passes"("id") ON DELETE cascade,
	"at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"action" text NOT NULL,
	"message" text NOT NULL,
	"detail" jsonb DEFAULT '{}'::jsonb NOT NULL
);
ALTER TABLE public."enrichment_pass_log" ENABLE ROW LEVEL SECURITY;
CREATE INDEX "idx_enrichment_pass_log_pass_id" ON public."enrichment_pass_log" ("pass_id");

-- Where an Edit comes from, when Enrichment proposed it: next to sweep_id and candidate_id.
ALTER TABLE public."research_edits"
	ADD COLUMN "pass_id" uuid REFERENCES public."enrichment_passes"("id") ON DELETE set null,
	ADD COLUMN "gap_id" uuid REFERENCES public."enrichment_gaps"("id") ON DELETE set null;
CREATE INDEX "idx_research_edits_pass_id" ON public."research_edits" ("pass_id");
CREATE INDEX "idx_research_edits_gap_id" ON public."research_edits" ("gap_id");

-- The Provision's icon, as a spec built from the vocabulary
-- (app/src/lib/icons/vocabulary.mjs). No color: it follows the root Category.
ALTER TABLE public."gov_provisions" ADD COLUMN "icon" jsonb;
