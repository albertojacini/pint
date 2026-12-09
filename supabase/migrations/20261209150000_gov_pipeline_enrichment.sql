-- What enrichment needs that identity did not.
-- Field meanings: app/src/lib/db/schema/government.ts and gov-pipeline.ts.

-- A Provision's Category: its place in the tree of policy areas.
ALTER TABLE public."gov_provisions"
  ADD COLUMN "category_id" uuid REFERENCES public."tax_categories"("id") ON DELETE SET NULL;

-- Where each fact of an Edit was read: payload field -> URLs, or 'TO VERIFY'.
ALTER TABLE public."gov_pipeline_edits"
  ADD COLUMN "sources" jsonb DEFAULT '{}'::jsonb NOT NULL;
