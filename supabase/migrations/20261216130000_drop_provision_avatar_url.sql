-- Provision icons are built from the vocabulary (gov_provisions.icon, #55),
-- no longer generated images: the image path goes. Issue #58.
ALTER TABLE public."gov_provisions" DROP COLUMN "avatar_url";
