-- A Change is one dated point on one record (GLOSSARY.md, "Change"): it gains
-- a kind, the field it moved with the old and new value, whether its date is
-- only the day Pint saw it, and its Documents. The date becomes a day, always
-- there. Provisions lose their changelog, a copy of their Changes.
-- Field meaning: app/src/lib/db/schema/government.ts. Issue #84.
ALTER TABLE public."gov_changes" ADD COLUMN "kind" text NOT NULL DEFAULT 'other';
ALTER TABLE public."gov_changes" ALTER COLUMN "kind" DROP DEFAULT;
ALTER TABLE public."gov_changes" ADD CONSTRAINT "gov_changes_kind_check"
  CHECK ("kind" IN ('step', 'postponed', 'cost', 'status', 'parameter', 'other'));
ALTER TABLE public."gov_changes" ADD COLUMN "field" text;
ALTER TABLE public."gov_changes" ADD COLUMN "old_value" text;
ALTER TABLE public."gov_changes" ADD COLUMN "new_value" text;
ALTER TABLE public."gov_changes" ADD CONSTRAINT "gov_changes_values_check"
  CHECK ("field" IS NOT NULL OR ("old_value" IS NULL AND "new_value" IS NULL));

-- A Change with no date is dated by the day it was recorded, and says so.
ALTER TABLE public."gov_changes" ADD COLUMN "seen" boolean NOT NULL DEFAULT false;
UPDATE public."gov_changes" SET "date" = "created_at", "seen" = true WHERE "date" IS NULL;
ALTER TABLE public."gov_changes" ALTER COLUMN "date" TYPE date USING ("date" AT TIME ZONE 'UTC')::date;
ALTER TABLE public."gov_changes" ALTER COLUMN "date" SET NOT NULL;

UPDATE public."gov_changes" SET "description" = 'Modifica' WHERE "description" IS NULL;
ALTER TABLE public."gov_changes" ADD CONSTRAINT "gov_changes_says_what"
  CHECK ("description" IS NOT NULL OR "field" IS NOT NULL);

CREATE TABLE public."gov_change_documents" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "change_id" uuid NOT NULL REFERENCES public."gov_changes"("id") ON DELETE CASCADE,
  "document_id" uuid NOT NULL REFERENCES public."sou_documents"("id") ON DELETE CASCADE,
  "created_at" timestamptz DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX "gov_change_documents_unique" ON public."gov_change_documents" ("change_id", "document_id");
CREATE INDEX "idx_gov_change_documents_document_id" ON public."gov_change_documents" ("document_id");

ALTER TABLE public."gov_provisions" DROP COLUMN "changelog";

-- The day the Document behind an Edit bears: it dates the Change the Edit writes.
ALTER TABLE public."research_edits" ADD COLUMN "dated" date;
