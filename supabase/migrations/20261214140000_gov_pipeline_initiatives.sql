-- The pipeline writes Initiatives too: a Candidate of kind initiative points
-- at its gov_initiatives row, and can be rejected as "not an Initiative".
-- Field meanings: app/src/lib/db/schema/gov-pipeline.ts.

ALTER TABLE public."gov_pipeline_candidates" ADD COLUMN "initiative_id" uuid;
ALTER TABLE public."gov_pipeline_candidates" ADD CONSTRAINT "gov_pipeline_candidates_initiative_id_gov_initiatives_id_fk" FOREIGN KEY ("initiative_id") REFERENCES "public"."gov_initiatives"("id") ON DELETE set null ON UPDATE no action;
CREATE INDEX "idx_gov_pipeline_candidates_initiative_id" ON public."gov_pipeline_candidates" USING btree ("initiative_id");

ALTER TABLE public."gov_pipeline_candidates" DROP CONSTRAINT "gov_pipeline_candidates_verdict_check";
ALTER TABLE public."gov_pipeline_candidates" ADD CONSTRAINT "gov_pipeline_candidates_verdict_check" CHECK ("gov_pipeline_candidates"."verdict" IN ('new', 'same-as-existing', 'not-a-provision', 'not-an-initiative', 'other-entity', 'unresolved'));
