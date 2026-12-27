-- What of an Entity Pint has looked at, by root Category: the day last swept
-- and the day last described, so a page can tell "nothing here" from "nobody
-- has looked yet". Written by the stores of the two pipelines when a Sweep or
-- a Pass is approved, not through Edits: evidence, no claim about the world
-- (docs/adr/0001). Field meaning: app/src/lib/db/schema/government.ts. Issue #97.
CREATE TABLE public."gov_coverage" (
  "entity_id" uuid NOT NULL REFERENCES public."gov_entities"("id") ON DELETE CASCADE,
  "category_id" uuid NOT NULL REFERENCES public."tax_categories"("id") ON DELETE CASCADE,
  "swept_on" date,
  "described_on" date,
  PRIMARY KEY ("entity_id", "category_id"),
  CONSTRAINT "gov_coverage_covered" CHECK (num_nonnulls("swept_on", "described_on") > 0)
);

-- What was approved before this table was there. A Pass that had only icons
-- to judge described nothing.
INSERT INTO public."gov_coverage" ("entity_id", "category_id", "swept_on", "described_on")
SELECT entity_id, category_id, max(swept_on), max(described_on)
FROM (
  SELECT entity_id, category_id, approved_at::date AS swept_on, NULL::date AS described_on
  FROM public."inventory_sweeps" WHERE approved_at IS NOT NULL
  UNION ALL
  SELECT p.entity_id, p.category_id, NULL, p.approved_at::date
  FROM public."enrichment_passes" p
  WHERE p.approved_at IS NOT NULL
    AND (SELECT bool_and(g.field = 'icon') FROM public."enrichment_gaps" g WHERE g.pass_id = p.id) IS NOT TRUE
) approved
GROUP BY entity_id, category_id;
