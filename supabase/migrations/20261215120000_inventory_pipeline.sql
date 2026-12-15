-- Staging tables of the Inventory pipeline (Sweeps, Checklists, Mentions,
-- Candidates, a log) and research_edits, the write path every research
-- pipeline shares. Vocabulary: GLOSSARY.md, "Pipeline". Field meanings:
-- app/src/lib/db/schema/inventory.ts and research.ts. Design: issue #33.
-- RLS is on with no policy: app users (anon, authenticated) get nothing; the
-- scripts in tooling/scripts/ connect as the database owner.

CREATE TABLE public."inventory_sweeps" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entity_id" uuid NOT NULL REFERENCES public."gov_entities"("id") ON DELETE cascade,
	"category_id" uuid NOT NULL REFERENCES public."tax_categories"("id") ON DELETE restrict,
	"started_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"approved_by" text,
	"approved_at" timestamp with time zone
);
ALTER TABLE public."inventory_sweeps" ENABLE ROW LEVEL SECURITY;
-- At most one open Sweep per Entity and root Category.
CREATE UNIQUE INDEX "inventory_sweeps_one_open" ON public."inventory_sweeps" ("entity_id", "category_id") WHERE "approved_at" IS NULL;

CREATE TABLE public."inventory_checklist_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sweep_id" uuid NOT NULL REFERENCES public."inventory_sweeps"("id") ON DELETE cascade,
	"place" text NOT NULL,
	"url" text,
	"outcome" text,
	"reason" text,
	-- clock_timestamp: entries added in one transaction keep their order.
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	CONSTRAINT "inventory_checklist_entries_sweep_place_unique" UNIQUE ("sweep_id", "place"),
	CONSTRAINT "inventory_checklist_entries_outcome_check" CHECK ("outcome" IN ('read', 'unavailable', 'not-applicable'))
);
ALTER TABLE public."inventory_checklist_entries" ENABLE ROW LEVEL SECURITY;

CREATE TABLE public."inventory_checklist_entry_documents" (
	"checklist_entry_id" uuid NOT NULL REFERENCES public."inventory_checklist_entries"("id") ON DELETE cascade,
	"document_id" uuid NOT NULL REFERENCES public."sou_documents"("id") ON DELETE cascade,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	PRIMARY KEY ("checklist_entry_id", "document_id")
);
ALTER TABLE public."inventory_checklist_entry_documents" ENABLE ROW LEVEL SECURITY;

CREATE TABLE public."inventory_mentions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"document_id" uuid NOT NULL REFERENCES public."sou_documents"("id") ON DELETE cascade,
	"wording" text NOT NULL,
	"context" text,
	-- clock_timestamp: Mentions recorded in one transaction keep their order.
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	CONSTRAINT "inventory_mentions_document_wording_unique" UNIQUE ("document_id", "wording")
);
ALTER TABLE public."inventory_mentions" ENABLE ROW LEVEL SECURITY;

CREATE TABLE public."inventory_candidates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entity_id" uuid NOT NULL REFERENCES public."gov_entities"("id") ON DELETE cascade,
	"category_id" uuid NOT NULL REFERENCES public."tax_categories"("id") ON DELETE restrict,
	"key" text NOT NULL,
	"title" text NOT NULL,
	"names" text[] DEFAULT '{}'::text[] NOT NULL,
	"verdict" text,
	"reason" text,
	"other_entity" text,
	"waiting_for" text,
	"waiting_on" text,
	"tagline" text,
	"status" text,
	"first_named_on" date,
	"parent_key" text,
	"external_ids" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"provision_id" uuid REFERENCES public."gov_provisions"("id") ON DELETE set null,
	"initiative_id" uuid REFERENCES public."gov_initiatives"("id") ON DELETE set null,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "inventory_candidates_entity_key_unique" UNIQUE ("entity_id", "key"),
	CONSTRAINT "inventory_candidates_verdict_check" CHECK ("verdict" IN ('provision', 'initiative', 'neither', 'other-entity')),
	CONSTRAINT "inventory_candidates_waiting_for_check" CHECK ("waiting_for" IN ('first-look', 'document', 'answer')),
	-- Judged, or open and saying what it waits for.
	CONSTRAINT "inventory_candidates_judged_or_waiting" CHECK ("verdict" IS NOT NULL OR "waiting_for" IS NOT NULL)
);
ALTER TABLE public."inventory_candidates" ENABLE ROW LEVEL SECURITY;
CREATE INDEX "idx_inventory_candidates_category_id" ON public."inventory_candidates" ("category_id");
CREATE INDEX "idx_inventory_candidates_provision_id" ON public."inventory_candidates" ("provision_id");
CREATE INDEX "idx_inventory_candidates_initiative_id" ON public."inventory_candidates" ("initiative_id");

CREATE TABLE public."inventory_candidate_mentions" (
	"candidate_id" uuid NOT NULL REFERENCES public."inventory_candidates"("id") ON DELETE cascade,
	"mention_id" uuid NOT NULL REFERENCES public."inventory_mentions"("id") ON DELETE cascade,
	PRIMARY KEY ("candidate_id", "mention_id")
);
ALTER TABLE public."inventory_candidate_mentions" ENABLE ROW LEVEL SECURITY;

CREATE TABLE public."inventory_sweep_log" (
	"seq" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
	"sweep_id" uuid NOT NULL REFERENCES public."inventory_sweeps"("id") ON DELETE cascade,
	"at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"action" text NOT NULL,
	"message" text NOT NULL,
	"detail" jsonb DEFAULT '{}'::jsonb NOT NULL
);
ALTER TABLE public."inventory_sweep_log" ENABLE ROW LEVEL SECURITY;
CREATE INDEX "idx_inventory_sweep_log_sweep_id" ON public."inventory_sweep_log" ("sweep_id");

CREATE TABLE public."research_edits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"seq" bigint GENERATED ALWAYS AS IDENTITY,
	"operation" text NOT NULL,
	"target_table" text NOT NULL,
	"target_id" uuid,
	"merge_source_id" uuid,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"confidence" real NOT NULL,
	"state" text DEFAULT 'pending' NOT NULL,
	"proposed_by" text NOT NULL,
	"sweep_id" uuid REFERENCES public."inventory_sweeps"("id") ON DELETE set null,
	"candidate_id" uuid REFERENCES public."inventory_candidates"("id") ON DELETE set null,
	"decided_by" text,
	"decided_at" timestamp with time zone,
	"applied_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "research_edits_operation_check" CHECK ("operation" IN ('create', 'update', 'merge', 'status', 'remove')),
	CONSTRAINT "research_edits_state_check" CHECK ("state" IN ('pending', 'approved', 'applied', 'rejected')),
	CONSTRAINT "research_edits_confidence_check" CHECK ("confidence" >= 0 AND "confidence" <= 1)
);
ALTER TABLE public."research_edits" ENABLE ROW LEVEL SECURITY;
CREATE INDEX "idx_research_edits_state" ON public."research_edits" ("state");
CREATE INDEX "idx_research_edits_target" ON public."research_edits" ("target_table", "target_id");
CREATE INDEX "idx_research_edits_sweep_id" ON public."research_edits" ("sweep_id");
CREATE INDEX "idx_research_edits_candidate_id" ON public."research_edits" ("candidate_id");
