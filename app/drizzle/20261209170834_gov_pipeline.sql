CREATE TABLE "gov_pipeline_candidates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entity_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"key" text NOT NULL,
	"title" text NOT NULL,
	"names" text[] DEFAULT '{}'::text[] NOT NULL,
	"verdict" text NOT NULL,
	"reason" text,
	"tagline" text,
	"status" text,
	"parent_key" text,
	"external_ids" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"notes" text,
	"provision_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gov_pipeline_candidates_kind_check" CHECK ("gov_pipeline_candidates"."kind" IN ('provision', 'initiative')),
	CONSTRAINT "gov_pipeline_candidates_verdict_check" CHECK ("gov_pipeline_candidates"."verdict" IN ('new', 'same-as-existing', 'not-a-provision', 'other-entity', 'unresolved'))
);
--> statement-breakpoint
ALTER TABLE "gov_pipeline_candidates" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "gov_pipeline_edits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"seq" bigint GENERATED ALWAYS AS IDENTITY (sequence name "gov_pipeline_edits_seq_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"run_id" uuid NOT NULL,
	"operation" text NOT NULL,
	"target_table" text NOT NULL,
	"target_id" uuid,
	"merge_source_id" uuid,
	"candidate_id" uuid,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"sources" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"class" text NOT NULL,
	"confidence" real NOT NULL,
	"state" text DEFAULT 'pending' NOT NULL,
	"decided_by" text,
	"decided_at" timestamp with time zone,
	"applied_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gov_pipeline_edits_operation_check" CHECK ("gov_pipeline_edits"."operation" IN ('create', 'update', 'merge', 'status')),
	CONSTRAINT "gov_pipeline_edits_state_check" CHECK ("gov_pipeline_edits"."state" IN ('pending', 'approved', 'applied', 'rejected')),
	CONSTRAINT "gov_pipeline_edits_confidence_check" CHECK ("gov_pipeline_edits"."confidence" >= 0 AND "gov_pipeline_edits"."confidence" <= 1)
);
--> statement-breakpoint
ALTER TABLE "gov_pipeline_edits" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "gov_pipeline_mentions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"candidate_id" uuid NOT NULL,
	"wording" text NOT NULL,
	"url" text NOT NULL,
	"seen_on" date NOT NULL,
	"context" text,
	"run_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "gov_pipeline_mentions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "gov_pipeline_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"request" text NOT NULL,
	"entity_id" uuid NOT NULL,
	"scope" text,
	"run_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gov_pipeline_runs_request_check" CHECK ("gov_pipeline_runs"."request" IN ('sweep', 'vet', 'review', 'enrich', 'migration'))
);
--> statement-breakpoint
ALTER TABLE "gov_pipeline_runs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "gov_provisions" ADD COLUMN "category_id" uuid;--> statement-breakpoint
ALTER TABLE "gov_pipeline_candidates" ADD CONSTRAINT "gov_pipeline_candidates_entity_id_gov_entities_id_fk" FOREIGN KEY ("entity_id") REFERENCES "public"."gov_entities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gov_pipeline_candidates" ADD CONSTRAINT "gov_pipeline_candidates_provision_id_gov_provisions_id_fk" FOREIGN KEY ("provision_id") REFERENCES "public"."gov_provisions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gov_pipeline_edits" ADD CONSTRAINT "gov_pipeline_edits_run_id_gov_pipeline_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."gov_pipeline_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gov_pipeline_edits" ADD CONSTRAINT "gov_pipeline_edits_candidate_id_gov_pipeline_candidates_id_fk" FOREIGN KEY ("candidate_id") REFERENCES "public"."gov_pipeline_candidates"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gov_pipeline_mentions" ADD CONSTRAINT "gov_pipeline_mentions_candidate_id_gov_pipeline_candidates_id_fk" FOREIGN KEY ("candidate_id") REFERENCES "public"."gov_pipeline_candidates"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gov_pipeline_mentions" ADD CONSTRAINT "gov_pipeline_mentions_run_id_gov_pipeline_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."gov_pipeline_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gov_pipeline_runs" ADD CONSTRAINT "gov_pipeline_runs_entity_id_gov_entities_id_fk" FOREIGN KEY ("entity_id") REFERENCES "public"."gov_entities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "gov_pipeline_candidates_entity_kind_key_unique" ON "gov_pipeline_candidates" USING btree ("entity_id","kind","key");--> statement-breakpoint
CREATE INDEX "idx_gov_pipeline_candidates_provision_id" ON "gov_pipeline_candidates" USING btree ("provision_id");--> statement-breakpoint
CREATE INDEX "idx_gov_pipeline_edits_run_id" ON "gov_pipeline_edits" USING btree ("run_id");--> statement-breakpoint
CREATE INDEX "idx_gov_pipeline_edits_state" ON "gov_pipeline_edits" USING btree ("state");--> statement-breakpoint
CREATE INDEX "idx_gov_pipeline_edits_target" ON "gov_pipeline_edits" USING btree ("target_table","target_id");--> statement-breakpoint
CREATE INDEX "idx_gov_pipeline_edits_candidate_id" ON "gov_pipeline_edits" USING btree ("candidate_id");--> statement-breakpoint
CREATE UNIQUE INDEX "gov_pipeline_mentions_candidate_url_wording_unique" ON "gov_pipeline_mentions" USING btree ("candidate_id","url","wording");--> statement-breakpoint
CREATE INDEX "idx_gov_pipeline_mentions_run_id" ON "gov_pipeline_mentions" USING btree ("run_id");--> statement-breakpoint
CREATE INDEX "idx_gov_pipeline_runs_entity_id" ON "gov_pipeline_runs" USING btree ("entity_id");--> statement-breakpoint
ALTER TABLE "gov_provisions" ADD CONSTRAINT "gov_provisions_category_id_tax_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."tax_categories"("id") ON DELETE set null ON UPDATE no action;