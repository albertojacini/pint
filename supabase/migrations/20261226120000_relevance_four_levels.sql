-- Relevance is a judged field on four levels (GLOSSARY.md, "Relevance"). The
-- 1-10 numbers it replaces had no rule behind them, so they are not converted:
-- a record without one gets a Gap in the next Pass. A Change has none.
-- Field meaning: app/src/lib/db/schema/government.ts. Issue #82.
UPDATE public."gov_provisions" SET "relevance" = NULL;
UPDATE public."gov_initiatives" SET "relevance" = NULL;
ALTER TABLE public."gov_provisions" DROP CONSTRAINT IF EXISTS "gov_provisions_relevance_check";
ALTER TABLE public."gov_provisions" ADD CONSTRAINT "gov_provisions_relevance_check" CHECK ("relevance" BETWEEN 1 AND 4);
ALTER TABLE public."gov_initiatives" DROP CONSTRAINT IF EXISTS "gov_initiatives_relevance_check";
ALTER TABLE public."gov_initiatives" ADD CONSTRAINT "gov_initiatives_relevance_check" CHECK ("relevance" BETWEEN 1 AND 4);
ALTER TABLE public."gov_changes" DROP COLUMN "relevance";
