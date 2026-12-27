-- An Artifact holds one sourced table particular to one record (GLOSSARY.md,
-- "Artifact"), written by applying an `artifact` Edit: its content becomes
-- JSON (columns and rows), its type a display hint, and it says the day its
-- data is as of. Origin and state are dropped. It belongs to a Provision or an
-- Initiative. Field meaning: app/src/lib/db/schema/knowledge.ts. Issue #91.

-- Only the seed ever wrote Artifacts, as CSV and prose: they are rewritten
-- there. A database that holds some is not converted, nor emptied unasked.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public."kno_artifacts") THEN
    RAISE EXCEPTION 'kno_artifacts holds % rows in the old shape: locally, run pnpm db:reset; elsewhere, delete or rewrite them first',
      (SELECT count(*) FROM public."kno_artifacts");
  END IF;
END $$;

ALTER TABLE public."kno_artifacts" DROP COLUMN "artifact_origin";
ALTER TABLE public."kno_artifacts" DROP COLUMN "state";
ALTER TABLE public."kno_artifacts" DROP COLUMN "state_notes";
ALTER TABLE public."kno_artifacts" DROP COLUMN "derivation_notes";
ALTER TABLE public."kno_artifacts" DROP COLUMN "artifact_type";
ALTER TABLE public."kno_artifacts" DROP COLUMN "content";
ALTER TABLE public."kno_artifacts" ADD COLUMN "type" text NOT NULL;
ALTER TABLE public."kno_artifacts" ADD CONSTRAINT "kno_artifacts_type_check"
  CHECK ("type" IN ('series', 'breakdown', 'table'));
ALTER TABLE public."kno_artifacts" ADD COLUMN "content" jsonb NOT NULL;
ALTER TABLE public."kno_artifacts" ADD COLUMN "as_of" date NOT NULL;
ALTER TABLE public."kno_artifacts" ADD COLUMN "note" text NOT NULL;

DROP TABLE public."gov_provision_artifacts";
CREATE TABLE public."gov_record_artifacts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "provision_id" uuid REFERENCES public."gov_provisions"("id") ON DELETE CASCADE,
  "initiative_id" uuid REFERENCES public."gov_initiatives"("id") ON DELETE CASCADE,
  "artifact_id" uuid NOT NULL REFERENCES public."kno_artifacts"("id") ON DELETE CASCADE,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "gov_record_artifacts_one_record" CHECK (num_nonnulls("provision_id", "initiative_id") = 1),
  CONSTRAINT "gov_record_artifacts_artifact_unique" UNIQUE ("artifact_id")
);
CREATE INDEX "idx_gov_record_artifacts_provision_id" ON public."gov_record_artifacts" ("provision_id");
CREATE INDEX "idx_gov_record_artifacts_initiative_id" ON public."gov_record_artifacts" ("initiative_id");

ALTER TABLE public."research_edits" DROP CONSTRAINT "research_edits_operation_check";
ALTER TABLE public."research_edits" ADD CONSTRAINT "research_edits_operation_check"
  CHECK ("operation" IN ('create', 'update', 'merge', 'status', 'remove', 'target', 'figure', 'change', 'artifact'));
