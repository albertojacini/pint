-- A Figure is one number with a unit about a Provision or an Initiative
-- (GLOSSARY.md, "Figure"), written by applying a `figure` Edit. It takes the
-- place of a Provision's highlights, free text no pipeline kept.
-- Field meaning: app/src/lib/db/schema/government.ts. Issue #87.
CREATE TABLE public."gov_figures" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "provision_id" uuid REFERENCES public."gov_provisions"("id") ON DELETE CASCADE,
  "initiative_id" uuid REFERENCES public."gov_initiatives"("id") ON DELETE CASCADE,
  "label" text NOT NULL,
  "value" numeric NOT NULL,
  "unit" text NOT NULL,
  "standing" text NOT NULL,
  "day" date,
  "position" integer NOT NULL,
  "document_id" uuid REFERENCES public."sou_documents"("id") ON DELETE SET NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "gov_figures_one_record" CHECK (num_nonnulls("provision_id", "initiative_id") = 1),
  CONSTRAINT "gov_figures_standing_check" CHECK ("standing" IN ('intended', 'observed')),
  CONSTRAINT "gov_figures_observed_on_a_day" CHECK ("standing" = 'intended' OR "day" IS NOT NULL),
  -- One row per record, label, standing and day, a missing day included.
  CONSTRAINT "gov_figures_unique" UNIQUE NULLS NOT DISTINCT ("provision_id", "initiative_id", "label", "standing", "day")
);
CREATE INDEX "idx_gov_figures_initiative_id" ON public."gov_figures" ("initiative_id");
CREATE INDEX "idx_gov_figures_document_id" ON public."gov_figures" ("document_id");

ALTER TABLE public."gov_provisions" DROP COLUMN "highlights";

ALTER TABLE public."research_edits" DROP CONSTRAINT "research_edits_operation_check";
ALTER TABLE public."research_edits" ADD CONSTRAINT "research_edits_operation_check"
  CHECK ("operation" IN ('create', 'update', 'merge', 'status', 'remove', 'target', 'figure'));
