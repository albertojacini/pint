-- ============================================================================
-- Comune di Milano's own site: comune.milano.it
--
-- A Document is an Entity's own when its Publisher is the Entity
-- (sou_publishers.entity_id, by host). Only the local seed declared any own
-- site, so elsewhere every Document came out outside and an announced
-- Initiative was never refused. New own sites are declared with
-- `pnpm inventory sites declare`; this marks the one site already swept.
--
-- Same rules as the store's declareOwnSite (tooling/scripts/inventory/store.mjs):
-- the host joins the Publisher that has it, else Milano's Publisher (by
-- Entity, then by name), else a new one; Publishers made for an address under
-- the host become Milano's. No-op where Milano does not exist or the seed
-- already did it.
-- ============================================================================

DO $$
DECLARE
  milano uuid;
  holder uuid;
BEGIN
  SELECT id INTO milano FROM public.gov_entities WHERE slug = 'comune-di-milano';
  IF milano IS NULL THEN
    RETURN;
  END IF;

  SELECT id INTO holder FROM public.sou_publishers WHERE 'comune.milano.it' = ANY(hosts) ORDER BY created_at LIMIT 1;
  IF holder IS NOT NULL THEN
    UPDATE public.sou_publishers SET entity_id = milano, updated_at = now() WHERE id = holder AND entity_id IS NULL;
  ELSE
    SELECT id INTO holder FROM public.sou_publishers WHERE entity_id = milano ORDER BY created_at LIMIT 1;
    IF holder IS NULL THEN
      SELECT id INTO holder FROM public.sou_publishers
      WHERE name = 'Comune di Milano' AND entity_id IS NULL ORDER BY created_at LIMIT 1;
    END IF;
    IF holder IS NOT NULL THEN
      UPDATE public.sou_publishers
      SET hosts = array_append(hosts, 'comune.milano.it'), entity_id = milano, updated_at = now()
      WHERE id = holder;
    ELSE
      INSERT INTO public.sou_publishers (name, url, publisher_type, hosts, entity_id)
      VALUES ('Comune di Milano', 'https://www.comune.milano.it', 'official', ARRAY['comune.milano.it'], milano);
    END IF;
  END IF;

  UPDATE public.sou_publishers SET entity_id = milano, updated_at = now()
  WHERE entity_id IS NULL AND cardinality(hosts) > 0
    AND NOT EXISTS (SELECT 1 FROM unnest(hosts) h WHERE h NOT LIKE '%.comune.milano.it');
END $$;
