-- The last two display columns of a Provision held hand-seeded, invented
-- content that no pipeline kept. Issue #93.
ALTER TABLE public."gov_provisions" DROP COLUMN "analysis", DROP COLUMN "console";
