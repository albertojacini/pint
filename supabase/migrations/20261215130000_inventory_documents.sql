-- ============================================================================
-- INVENTORY: Documents collected under a Sweep's Checklist (issue #39)
-- ============================================================================
-- A Document is a snapshot: the text of one address on the day it was
-- fetched, with how it was obtained and its Publisher. The Inventory's store
-- (tooling/scripts/inventory/store.mjs) writes Documents directly, not
-- through Edits. Field meanings: app/src/lib/db/schema/sources.ts.

-- ----------------------------------------------------------------------------
-- Publishers: each Entity's own sites are known
-- ----------------------------------------------------------------------------

-- The Entity this Publisher is: its own pages. Empty for a Publisher outside
-- every Entity (a newspaper, an association).
ALTER TABLE public.sou_publishers
  ADD COLUMN entity_id uuid REFERENCES public.gov_entities(id) ON DELETE SET NULL;

-- The hosts of its sites, without "www." ("comune.milano.it"). A Document's
-- Publisher is the one whose host its address is on (or under, for a
-- subdomain).
ALTER TABLE public.sou_publishers
  ADD COLUMN hosts text[] NOT NULL DEFAULT '{}';

CREATE INDEX idx_sou_publishers_entity ON public.sou_publishers(entity_id);
CREATE INDEX idx_sou_publishers_hosts ON public.sou_publishers USING gin (hosts);

-- ----------------------------------------------------------------------------
-- Documents: slimmed to what is used
-- ----------------------------------------------------------------------------

DROP TRIGGER IF EXISTS set_updated_at_sou_documents ON public.sou_documents;

ALTER TABLE public.sou_documents
  DROP COLUMN language,
  DROP COLUMN published_at,
  DROP COLUMN fetch_status,
  DROP COLUMN fetch_error,
  DROP COLUMN processing_status,
  DROP COLUMN summary,
  DROP COLUMN extracted_data,
  DROP COLUMN metadata,
  DROP COLUMN updated_at,
  DROP COLUMN document_category,
  DROP COLUMN administrative_level,
  DROP COLUMN fiscal_year,
  DROP COLUMN classification_method,
  DROP COLUMN embedding_status,
  DROP COLUMN chunk_count,
  DROP COLUMN file_path;

ALTER TABLE public.sou_documents RENAME COLUMN raw_content TO text;

-- How it was obtained: fetched by the store as a browser would, read through
-- the user's browser, or supplied by the user as a file. Empty only on
-- Documents from before the Inventory.
ALTER TABLE public.sou_documents
  ADD COLUMN obtained text CHECK (obtained IN ('fetched', 'browser', 'supplied'));

-- A Document the Inventory collected is complete: its text, the hash of that
-- text, the day and its Publisher.
ALTER TABLE public.sou_documents
  ADD CONSTRAINT sou_documents_collected_complete CHECK (
    obtained IS NULL
    OR (text IS NOT NULL AND content_hash IS NOT NULL AND fetched_at IS NOT NULL AND publisher_id IS NOT NULL)
  );

-- The latest snapshot of an address.
CREATE INDEX idx_sou_documents_url_fetched ON public.sou_documents(url, fetched_at DESC);

-- ----------------------------------------------------------------------------
-- Checklist entries to Documents: what collecting found
-- ----------------------------------------------------------------------------

-- new: the first Document of its address; changed: a new Document of an
-- address whose text changed since the last one, which stays; unchanged: the
-- address gave the same text as its last Document, so nothing was stored and
-- that Document is the one linked.
ALTER TABLE public.inventory_checklist_entry_documents
  ADD COLUMN change text NOT NULL CHECK (change IN ('new', 'changed', 'unchanged'));
