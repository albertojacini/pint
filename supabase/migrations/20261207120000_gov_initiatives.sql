-- Initiatives: efforts with an intended end state, judged on delivery.
-- See gov_initiatives in app/src/lib/db/schema/government.ts.

CREATE TABLE public.gov_initiatives (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  entity_id uuid NOT NULL REFERENCES public.gov_entities(id) ON DELETE CASCADE,
  administration_id uuid REFERENCES public.gov_administrations(id) ON DELETE SET NULL,
  title text NOT NULL,
  slug text NOT NULL,
  tagline text,
  description text,
  avatar_url text,
  status text DEFAULT 'planned' NOT NULL
    CHECK (status IN ('planned', 'in_progress', 'delivered', 'dropped')),
  relevance integer,
  created_at timestamptz DEFAULT now() NOT NULL,
  updated_at timestamptz DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX gov_initiatives_entity_slug_unique ON public.gov_initiatives (entity_id, slug);
CREATE INDEX idx_gov_initiatives_administration_id ON public.gov_initiatives (administration_id);

CREATE TRIGGER set_updated_at_gov_initiatives
  BEFORE UPDATE ON public.gov_initiatives
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

CREATE TABLE public.gov_initiative_provisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  initiative_id uuid NOT NULL REFERENCES public.gov_initiatives(id) ON DELETE CASCADE,
  provision_id uuid NOT NULL REFERENCES public.gov_provisions(id) ON DELETE CASCADE,
  effect text NOT NULL CHECK (effect IN ('creates', 'changes')),
  created_at timestamptz DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX gov_initiative_provisions_unique ON public.gov_initiative_provisions (initiative_id, provision_id);
CREATE INDEX idx_gov_initiative_provisions_provision_id ON public.gov_initiative_provisions (provision_id);

-- Changes can now target initiatives (e.g. a status change or a rescoping).
ALTER TABLE public.gov_changes DROP CONSTRAINT gov_changes_target_type_check;
ALTER TABLE public.gov_changes ADD CONSTRAINT gov_changes_target_type_check
  CHECK (target_type IN ('provision', 'initiative', 'entity', 'administration'));
