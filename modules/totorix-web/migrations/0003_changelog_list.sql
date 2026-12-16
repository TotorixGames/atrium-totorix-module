-- Changelog entries either as free text or as a structured list (sections with added/removed/changed/fixed items)
ALTER TABLE changelogs ADD COLUMN format text NOT NULL DEFAULT 'text' CHECK (format IN ('text', 'list'));
ALTER TABLE changelogs ADD COLUMN sections jsonb NOT NULL DEFAULT '[]'::jsonb;
