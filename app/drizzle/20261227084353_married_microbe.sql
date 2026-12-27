CREATE TABLE "gov_coverage" (
	"entity_id" uuid NOT NULL,
	"category_id" uuid NOT NULL,
	"swept_on" date,
	"described_on" date,
	CONSTRAINT "gov_coverage_entity_id_category_id_pk" PRIMARY KEY("entity_id","category_id"),
	CONSTRAINT "gov_coverage_covered" CHECK (num_nonnulls("gov_coverage"."swept_on", "gov_coverage"."described_on") > 0)
);
--> statement-breakpoint
CREATE TABLE "gov_figures" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provision_id" uuid,
	"initiative_id" uuid,
	"label" text NOT NULL,
	"value" numeric NOT NULL,
	"unit" text NOT NULL,
	"standing" text NOT NULL,
	"day" date,
	"position" integer NOT NULL,
	"document_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gov_figures_unique" UNIQUE NULLS NOT DISTINCT("provision_id","initiative_id","label","standing","day"),
	CONSTRAINT "gov_figures_one_record" CHECK (num_nonnulls("gov_figures"."provision_id", "gov_figures"."initiative_id") = 1),
	CONSTRAINT "gov_figures_standing_check" CHECK ("gov_figures"."standing" IN ('intended', 'observed')),
	CONSTRAINT "gov_figures_observed_on_a_day" CHECK ("gov_figures"."standing" = 'intended' OR "gov_figures"."day" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "gov_record_artifacts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provision_id" uuid,
	"initiative_id" uuid,
	"artifact_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gov_record_artifacts_artifact_unique" UNIQUE("artifact_id"),
	CONSTRAINT "gov_record_artifacts_one_record" CHECK (num_nonnulls("gov_record_artifacts"."provision_id", "gov_record_artifacts"."initiative_id") = 1)
);
--> statement-breakpoint
CREATE TABLE "gov_record_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provision_id" uuid,
	"initiative_id" uuid,
	"document_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gov_record_documents_one_record" CHECK (num_nonnulls("gov_record_documents"."provision_id", "gov_record_documents"."initiative_id") = 1)
);
--> statement-breakpoint
CREATE TABLE "inventory_candidate_mentions" (
	"candidate_id" uuid NOT NULL,
	"mention_id" uuid NOT NULL,
	CONSTRAINT "inventory_candidate_mentions_candidate_id_mention_id_pk" PRIMARY KEY("candidate_id","mention_id")
);
--> statement-breakpoint
ALTER TABLE "inventory_candidate_mentions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "inventory_candidates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entity_id" uuid NOT NULL,
	"category_id" uuid NOT NULL,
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
	"provision_id" uuid,
	"initiative_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "inventory_candidates_verdict_check" CHECK ("inventory_candidates"."verdict" IN ('provision', 'initiative', 'neither', 'other-entity')),
	CONSTRAINT "inventory_candidates_waiting_for_check" CHECK ("inventory_candidates"."waiting_for" IN ('first-look', 'document', 'answer')),
	CONSTRAINT "inventory_candidates_judged_or_waiting" CHECK ("inventory_candidates"."verdict" IS NOT NULL OR "inventory_candidates"."waiting_for" IS NOT NULL)
);
--> statement-breakpoint
ALTER TABLE "inventory_candidates" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "inventory_checklist_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sweep_id" uuid NOT NULL,
	"place" text NOT NULL,
	"url" text,
	"outcome" text,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	CONSTRAINT "inventory_checklist_entries_outcome_check" CHECK ("inventory_checklist_entries"."outcome" IN ('read', 'unavailable', 'not-applicable'))
);
--> statement-breakpoint
ALTER TABLE "inventory_checklist_entries" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "inventory_checklist_entry_documents" (
	"checklist_entry_id" uuid NOT NULL,
	"document_id" uuid NOT NULL,
	"change" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	CONSTRAINT "inventory_checklist_entry_documents_checklist_entry_id_document_id_pk" PRIMARY KEY("checklist_entry_id","document_id")
);
--> statement-breakpoint
ALTER TABLE "inventory_checklist_entry_documents" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "inventory_mentions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"document_id" uuid NOT NULL,
	"wording" text NOT NULL,
	"context" text,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "inventory_mentions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "inventory_sweep_log" (
	"seq" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "inventory_sweep_log_seq_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"sweep_id" uuid NOT NULL,
	"at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"action" text NOT NULL,
	"message" text NOT NULL,
	"detail" jsonb DEFAULT '{}'::jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "inventory_sweep_log" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "inventory_sweeps" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entity_id" uuid NOT NULL,
	"category_id" uuid NOT NULL,
	"started_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"approved_by" text,
	"approved_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "inventory_sweeps" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "research_edits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"seq" bigint GENERATED ALWAYS AS IDENTITY (sequence name "research_edits_seq_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"operation" text NOT NULL,
	"target_table" text NOT NULL,
	"target_id" uuid,
	"merge_source_id" uuid,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"document_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"dated" date,
	"confidence" real NOT NULL,
	"state" text DEFAULT 'pending' NOT NULL,
	"proposed_by" text NOT NULL,
	"sweep_id" uuid,
	"candidate_id" uuid,
	"pass_id" uuid,
	"gap_id" uuid,
	"decided_by" text,
	"decided_at" timestamp with time zone,
	"applied_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "research_edits_operation_check" CHECK ("research_edits"."operation" IN ('create', 'update', 'merge', 'status', 'remove', 'target', 'figure', 'change', 'artifact')),
	CONSTRAINT "research_edits_state_check" CHECK ("research_edits"."state" IN ('pending', 'approved', 'applied', 'rejected')),
	CONSTRAINT "research_edits_confidence_check" CHECK ("research_edits"."confidence" >= 0 AND "research_edits"."confidence" <= 1)
);
--> statement-breakpoint
ALTER TABLE "research_edits" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "enrichment_gap_documents" (
	"gap_id" uuid NOT NULL,
	"document_id" uuid NOT NULL,
	"change" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	CONSTRAINT "enrichment_gap_documents_pkey" PRIMARY KEY("gap_id","document_id"),
	CONSTRAINT "enrichment_gap_documents_change_check" CHECK ("enrichment_gap_documents"."change" IN ('new', 'changed', 'unchanged'))
);
--> statement-breakpoint
ALTER TABLE "enrichment_gap_documents" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "enrichment_gaps" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pass_id" uuid NOT NULL,
	"record_table" text NOT NULL,
	"record_id" uuid NOT NULL,
	"field" text NOT NULL,
	"outcome" text,
	"reason" text,
	"waiting_for" text,
	"waiting_on" text,
	"value" jsonb,
	"quote" text,
	"document_id" uuid,
	"consulted_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"cited_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"superseded" jsonb,
	"basis" jsonb,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "enrichment_gaps_pass_record_field_unique" UNIQUE("pass_id","record_table","record_id","field"),
	CONSTRAINT "enrichment_gaps_record_table_check" CHECK ("enrichment_gaps"."record_table" IN ('gov_provisions', 'gov_initiatives')),
	CONSTRAINT "enrichment_gaps_outcome_check" CHECK ("enrichment_gaps"."outcome" IN ('proposed', 'confirmed', 'not-found', 'no-fit', 'not-applicable', 'waiting')),
	CONSTRAINT "enrichment_gaps_waiting_for_check" CHECK ("enrichment_gaps"."waiting_for" IN ('document', 'answer')),
	CONSTRAINT "enrichment_gaps_waiting" CHECK (("enrichment_gaps"."outcome" = 'waiting') = ("enrichment_gaps"."waiting_for" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "enrichment_gaps" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "enrichment_pass_log" (
	"seq" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "enrichment_pass_log_seq_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"pass_id" uuid NOT NULL,
	"at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"action" text NOT NULL,
	"message" text NOT NULL,
	"detail" jsonb DEFAULT '{}'::jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "enrichment_pass_log" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "enrichment_passes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entity_id" uuid NOT NULL,
	"category_id" uuid NOT NULL,
	"started_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"approved_by" text,
	"approved_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "enrichment_passes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "gov_provision_artifacts" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "gov_pipeline_candidates" CASCADE;--> statement-breakpoint
DROP TABLE "gov_pipeline_edits" CASCADE;--> statement-breakpoint
DROP TABLE "gov_pipeline_mentions" CASCADE;--> statement-breakpoint
DROP TABLE "gov_pipeline_runs" CASCADE;--> statement-breakpoint
DROP TABLE "gov_provision_artifacts" CASCADE;--> statement-breakpoint
DROP INDEX "idx_sou_documents_fetch_status";--> statement-breakpoint
DROP INDEX "idx_sou_documents_processing_status";--> statement-breakpoint
DROP INDEX "idx_sou_documents_published_at";--> statement-breakpoint
ALTER TABLE "kno_artifacts" ALTER COLUMN "content" SET DATA TYPE jsonb;--> statement-breakpoint
ALTER TABLE "kno_artifacts" ALTER COLUMN "content" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "gov_changes" ALTER COLUMN "date" SET DATA TYPE date;--> statement-breakpoint
ALTER TABLE "gov_changes" ALTER COLUMN "date" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "gov_initiatives" ALTER COLUMN "status" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "gov_initiatives" ALTER COLUMN "status" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "gov_provisions" ALTER COLUMN "status" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "gov_provisions" ALTER COLUMN "status" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "kno_artifacts" ADD COLUMN "type" text NOT NULL;--> statement-breakpoint
ALTER TABLE "kno_artifacts" ADD COLUMN "as_of" date NOT NULL;--> statement-breakpoint
ALTER TABLE "kno_artifacts" ADD COLUMN "note" text NOT NULL;--> statement-breakpoint
ALTER TABLE "gov_changes" ADD COLUMN "kind" text NOT NULL;--> statement-breakpoint
ALTER TABLE "gov_changes" ADD COLUMN "field" text;--> statement-breakpoint
ALTER TABLE "gov_changes" ADD COLUMN "old_value" text;--> statement-breakpoint
ALTER TABLE "gov_changes" ADD COLUMN "new_value" text;--> statement-breakpoint
ALTER TABLE "gov_changes" ADD COLUMN "seen" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "sou_documents" ADD COLUMN "text" text;--> statement-breakpoint
ALTER TABLE "sou_documents" ADD COLUMN "obtained" text;--> statement-breakpoint
ALTER TABLE "gov_initiatives" ADD COLUMN "other_names" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "gov_initiatives" ADD COLUMN "checked_on" date;--> statement-breakpoint
ALTER TABLE "gov_initiatives" ADD COLUMN "category_id" uuid;--> statement-breakpoint
ALTER TABLE "gov_initiatives" ADD COLUMN "first_named_on" date;--> statement-breakpoint
ALTER TABLE "gov_provisions" ADD COLUMN "other_names" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "gov_provisions" ADD COLUMN "checked_on" date;--> statement-breakpoint
ALTER TABLE "gov_provisions" ADD COLUMN "icon" jsonb;--> statement-breakpoint
ALTER TABLE "sou_publishers" ADD COLUMN "entity_id" uuid;--> statement-breakpoint
ALTER TABLE "sou_publishers" ADD COLUMN "hosts" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "gov_coverage" ADD CONSTRAINT "gov_coverage_entity_id_gov_entities_id_fk" FOREIGN KEY ("entity_id") REFERENCES "public"."gov_entities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gov_coverage" ADD CONSTRAINT "gov_coverage_category_id_tax_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."tax_categories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gov_figures" ADD CONSTRAINT "gov_figures_provision_id_gov_provisions_id_fk" FOREIGN KEY ("provision_id") REFERENCES "public"."gov_provisions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gov_figures" ADD CONSTRAINT "gov_figures_initiative_id_gov_initiatives_id_fk" FOREIGN KEY ("initiative_id") REFERENCES "public"."gov_initiatives"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gov_figures" ADD CONSTRAINT "gov_figures_document_id_sou_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."sou_documents"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gov_record_artifacts" ADD CONSTRAINT "gov_record_artifacts_provision_id_gov_provisions_id_fk" FOREIGN KEY ("provision_id") REFERENCES "public"."gov_provisions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gov_record_artifacts" ADD CONSTRAINT "gov_record_artifacts_initiative_id_gov_initiatives_id_fk" FOREIGN KEY ("initiative_id") REFERENCES "public"."gov_initiatives"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gov_record_artifacts" ADD CONSTRAINT "gov_record_artifacts_artifact_id_kno_artifacts_id_fk" FOREIGN KEY ("artifact_id") REFERENCES "public"."kno_artifacts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gov_record_documents" ADD CONSTRAINT "gov_record_documents_provision_id_gov_provisions_id_fk" FOREIGN KEY ("provision_id") REFERENCES "public"."gov_provisions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gov_record_documents" ADD CONSTRAINT "gov_record_documents_initiative_id_gov_initiatives_id_fk" FOREIGN KEY ("initiative_id") REFERENCES "public"."gov_initiatives"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gov_record_documents" ADD CONSTRAINT "gov_record_documents_document_id_sou_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."sou_documents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_candidate_mentions" ADD CONSTRAINT "inventory_candidate_mentions_candidate_id_inventory_candidates_id_fk" FOREIGN KEY ("candidate_id") REFERENCES "public"."inventory_candidates"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_candidate_mentions" ADD CONSTRAINT "inventory_candidate_mentions_mention_id_inventory_mentions_id_fk" FOREIGN KEY ("mention_id") REFERENCES "public"."inventory_mentions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_candidates" ADD CONSTRAINT "inventory_candidates_entity_id_gov_entities_id_fk" FOREIGN KEY ("entity_id") REFERENCES "public"."gov_entities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_candidates" ADD CONSTRAINT "inventory_candidates_category_id_tax_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."tax_categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_candidates" ADD CONSTRAINT "inventory_candidates_provision_id_gov_provisions_id_fk" FOREIGN KEY ("provision_id") REFERENCES "public"."gov_provisions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_candidates" ADD CONSTRAINT "inventory_candidates_initiative_id_gov_initiatives_id_fk" FOREIGN KEY ("initiative_id") REFERENCES "public"."gov_initiatives"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_checklist_entries" ADD CONSTRAINT "inventory_checklist_entries_sweep_id_inventory_sweeps_id_fk" FOREIGN KEY ("sweep_id") REFERENCES "public"."inventory_sweeps"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_checklist_entry_documents" ADD CONSTRAINT "inventory_checklist_entry_documents_checklist_entry_id_inventory_checklist_entries_id_fk" FOREIGN KEY ("checklist_entry_id") REFERENCES "public"."inventory_checklist_entries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_checklist_entry_documents" ADD CONSTRAINT "inventory_checklist_entry_documents_document_id_sou_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."sou_documents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_mentions" ADD CONSTRAINT "inventory_mentions_document_id_sou_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."sou_documents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_sweep_log" ADD CONSTRAINT "inventory_sweep_log_sweep_id_inventory_sweeps_id_fk" FOREIGN KEY ("sweep_id") REFERENCES "public"."inventory_sweeps"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_sweeps" ADD CONSTRAINT "inventory_sweeps_entity_id_gov_entities_id_fk" FOREIGN KEY ("entity_id") REFERENCES "public"."gov_entities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_sweeps" ADD CONSTRAINT "inventory_sweeps_category_id_tax_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."tax_categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "research_edits" ADD CONSTRAINT "research_edits_sweep_id_inventory_sweeps_id_fk" FOREIGN KEY ("sweep_id") REFERENCES "public"."inventory_sweeps"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "research_edits" ADD CONSTRAINT "research_edits_candidate_id_inventory_candidates_id_fk" FOREIGN KEY ("candidate_id") REFERENCES "public"."inventory_candidates"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "research_edits" ADD CONSTRAINT "research_edits_pass_id_enrichment_passes_id_fk" FOREIGN KEY ("pass_id") REFERENCES "public"."enrichment_passes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "research_edits" ADD CONSTRAINT "research_edits_gap_id_enrichment_gaps_id_fk" FOREIGN KEY ("gap_id") REFERENCES "public"."enrichment_gaps"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enrichment_gap_documents" ADD CONSTRAINT "enrichment_gap_documents_gap_id_enrichment_gaps_id_fk" FOREIGN KEY ("gap_id") REFERENCES "public"."enrichment_gaps"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enrichment_gap_documents" ADD CONSTRAINT "enrichment_gap_documents_document_id_sou_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."sou_documents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enrichment_gaps" ADD CONSTRAINT "enrichment_gaps_pass_id_enrichment_passes_id_fk" FOREIGN KEY ("pass_id") REFERENCES "public"."enrichment_passes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enrichment_gaps" ADD CONSTRAINT "enrichment_gaps_document_id_sou_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."sou_documents"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enrichment_pass_log" ADD CONSTRAINT "enrichment_pass_log_pass_id_enrichment_passes_id_fk" FOREIGN KEY ("pass_id") REFERENCES "public"."enrichment_passes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enrichment_passes" ADD CONSTRAINT "enrichment_passes_entity_id_gov_entities_id_fk" FOREIGN KEY ("entity_id") REFERENCES "public"."gov_entities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enrichment_passes" ADD CONSTRAINT "enrichment_passes_category_id_tax_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."tax_categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_gov_figures_initiative_id" ON "gov_figures" USING btree ("initiative_id");--> statement-breakpoint
CREATE INDEX "idx_gov_figures_document_id" ON "gov_figures" USING btree ("document_id");--> statement-breakpoint
CREATE INDEX "idx_gov_record_artifacts_provision_id" ON "gov_record_artifacts" USING btree ("provision_id");--> statement-breakpoint
CREATE INDEX "idx_gov_record_artifacts_initiative_id" ON "gov_record_artifacts" USING btree ("initiative_id");--> statement-breakpoint
CREATE UNIQUE INDEX "gov_record_documents_provision_unique" ON "gov_record_documents" USING btree ("provision_id","document_id") WHERE "gov_record_documents"."provision_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "gov_record_documents_initiative_unique" ON "gov_record_documents" USING btree ("initiative_id","document_id") WHERE "gov_record_documents"."initiative_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_gov_record_documents_document_id" ON "gov_record_documents" USING btree ("document_id");--> statement-breakpoint
CREATE UNIQUE INDEX "inventory_candidates_entity_key_unique" ON "inventory_candidates" USING btree ("entity_id","key");--> statement-breakpoint
CREATE INDEX "idx_inventory_candidates_category_id" ON "inventory_candidates" USING btree ("category_id");--> statement-breakpoint
CREATE INDEX "idx_inventory_candidates_provision_id" ON "inventory_candidates" USING btree ("provision_id");--> statement-breakpoint
CREATE INDEX "idx_inventory_candidates_initiative_id" ON "inventory_candidates" USING btree ("initiative_id");--> statement-breakpoint
CREATE UNIQUE INDEX "inventory_checklist_entries_sweep_place_unique" ON "inventory_checklist_entries" USING btree ("sweep_id","place");--> statement-breakpoint
CREATE UNIQUE INDEX "inventory_mentions_document_wording_unique" ON "inventory_mentions" USING btree ("document_id","wording");--> statement-breakpoint
CREATE INDEX "idx_inventory_sweep_log_sweep_id" ON "inventory_sweep_log" USING btree ("sweep_id");--> statement-breakpoint
CREATE UNIQUE INDEX "inventory_sweeps_one_open" ON "inventory_sweeps" USING btree ("entity_id","category_id") WHERE "inventory_sweeps"."approved_at" IS NULL;--> statement-breakpoint
CREATE INDEX "idx_research_edits_state" ON "research_edits" USING btree ("state");--> statement-breakpoint
CREATE INDEX "idx_research_edits_target" ON "research_edits" USING btree ("target_table","target_id");--> statement-breakpoint
CREATE INDEX "idx_research_edits_sweep_id" ON "research_edits" USING btree ("sweep_id");--> statement-breakpoint
CREATE INDEX "idx_research_edits_candidate_id" ON "research_edits" USING btree ("candidate_id");--> statement-breakpoint
CREATE INDEX "idx_research_edits_pass_id" ON "research_edits" USING btree ("pass_id");--> statement-breakpoint
CREATE INDEX "idx_research_edits_gap_id" ON "research_edits" USING btree ("gap_id");--> statement-breakpoint
CREATE INDEX "idx_enrichment_gap_documents_document_id" ON "enrichment_gap_documents" USING btree ("document_id");--> statement-breakpoint
CREATE INDEX "idx_enrichment_gaps_record" ON "enrichment_gaps" USING btree ("record_table","record_id");--> statement-breakpoint
CREATE INDEX "idx_enrichment_pass_log_pass_id" ON "enrichment_pass_log" USING btree ("pass_id");--> statement-breakpoint
CREATE UNIQUE INDEX "enrichment_passes_one_open" ON "enrichment_passes" USING btree ("entity_id","category_id") WHERE "enrichment_passes"."approved_at" IS NULL;--> statement-breakpoint
ALTER TABLE "gov_initiatives" ADD CONSTRAINT "gov_initiatives_category_id_tax_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."tax_categories"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sou_publishers" ADD CONSTRAINT "sou_publishers_entity_id_gov_entities_id_fk" FOREIGN KEY ("entity_id") REFERENCES "public"."gov_entities"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_sou_documents_url_fetched" ON "sou_documents" USING btree ("url","fetched_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "idx_gov_initiatives_category_id" ON "gov_initiatives" USING btree ("category_id");--> statement-breakpoint
CREATE INDEX "idx_sou_publishers_entity" ON "sou_publishers" USING btree ("entity_id");--> statement-breakpoint
ALTER TABLE "kno_artifacts" DROP COLUMN "artifact_origin";--> statement-breakpoint
ALTER TABLE "kno_artifacts" DROP COLUMN "artifact_type";--> statement-breakpoint
ALTER TABLE "kno_artifacts" DROP COLUMN "state";--> statement-breakpoint
ALTER TABLE "kno_artifacts" DROP COLUMN "state_notes";--> statement-breakpoint
ALTER TABLE "kno_artifacts" DROP COLUMN "derivation_notes";--> statement-breakpoint
ALTER TABLE "gov_changes" DROP COLUMN "relevance";--> statement-breakpoint
ALTER TABLE "sou_documents" DROP COLUMN "document_category";--> statement-breakpoint
ALTER TABLE "sou_documents" DROP COLUMN "administrative_level";--> statement-breakpoint
ALTER TABLE "sou_documents" DROP COLUMN "fiscal_year";--> statement-breakpoint
ALTER TABLE "sou_documents" DROP COLUMN "classification_method";--> statement-breakpoint
ALTER TABLE "sou_documents" DROP COLUMN "language";--> statement-breakpoint
ALTER TABLE "sou_documents" DROP COLUMN "published_at";--> statement-breakpoint
ALTER TABLE "sou_documents" DROP COLUMN "raw_content";--> statement-breakpoint
ALTER TABLE "sou_documents" DROP COLUMN "file_path";--> statement-breakpoint
ALTER TABLE "sou_documents" DROP COLUMN "fetch_status";--> statement-breakpoint
ALTER TABLE "sou_documents" DROP COLUMN "fetch_error";--> statement-breakpoint
ALTER TABLE "sou_documents" DROP COLUMN "processing_status";--> statement-breakpoint
ALTER TABLE "sou_documents" DROP COLUMN "embedding_status";--> statement-breakpoint
ALTER TABLE "sou_documents" DROP COLUMN "chunk_count";--> statement-breakpoint
ALTER TABLE "sou_documents" DROP COLUMN "summary";--> statement-breakpoint
ALTER TABLE "sou_documents" DROP COLUMN "extracted_data";--> statement-breakpoint
ALTER TABLE "sou_documents" DROP COLUMN "metadata";--> statement-breakpoint
ALTER TABLE "sou_documents" DROP COLUMN "updated_at";--> statement-breakpoint
ALTER TABLE "gov_provisions" DROP COLUMN "avatar_url";--> statement-breakpoint
ALTER TABLE "gov_provisions" DROP COLUMN "analysis";--> statement-breakpoint
ALTER TABLE "gov_provisions" DROP COLUMN "highlights";--> statement-breakpoint
ALTER TABLE "gov_provisions" DROP COLUMN "changelog";--> statement-breakpoint
ALTER TABLE "gov_provisions" DROP COLUMN "console";--> statement-breakpoint
ALTER TABLE "kno_artifacts" ADD CONSTRAINT "kno_artifacts_type_check" CHECK ("kno_artifacts"."type" IN ('series', 'breakdown', 'table'));--> statement-breakpoint
ALTER TABLE "gov_changes" ADD CONSTRAINT "gov_changes_kind_check" CHECK ("gov_changes"."kind" IN ('step', 'postponed', 'cost', 'status', 'parameter', 'other'));--> statement-breakpoint
ALTER TABLE "gov_changes" ADD CONSTRAINT "gov_changes_values_check" CHECK ("gov_changes"."field" IS NOT NULL OR ("gov_changes"."old_value" IS NULL AND "gov_changes"."new_value" IS NULL));--> statement-breakpoint
ALTER TABLE "gov_changes" ADD CONSTRAINT "gov_changes_says_what" CHECK ("gov_changes"."description" IS NOT NULL OR "gov_changes"."field" IS NOT NULL);