-- Additive public dossier fields. Apply once following 009_ip_catalog.sql.
ALTER TABLE ip_catalog ADD COLUMN owner_fa TEXT NOT NULL DEFAULT '';
ALTER TABLE ip_catalog ADD COLUMN owner_en TEXT NOT NULL DEFAULT '';
ALTER TABLE ip_catalog ADD COLUMN format_fa TEXT NOT NULL DEFAULT '';
ALTER TABLE ip_catalog ADD COLUMN format_en TEXT NOT NULL DEFAULT '';
ALTER TABLE ip_catalog ADD COLUMN languages_fa TEXT NOT NULL DEFAULT '';
ALTER TABLE ip_catalog ADD COLUMN languages_en TEXT NOT NULL DEFAULT '';
ALTER TABLE ip_catalog ADD COLUMN trailer_url TEXT NOT NULL DEFAULT '';
ALTER TABLE ip_catalog ADD COLUMN deck_url TEXT NOT NULL DEFAULT '';
ALTER TABLE ip_catalog ADD COLUMN gallery_1 TEXT;
ALTER TABLE ip_catalog ADD COLUMN gallery_2 TEXT;
ALTER TABLE ip_catalog ADD COLUMN gallery_3 TEXT;
ALTER TABLE ip_catalog ADD COLUMN gallery_4 TEXT;
ALTER TABLE ip_catalog ADD COLUMN parent_ip_id TEXT REFERENCES ip_catalog(id);
CREATE INDEX IF NOT EXISTS idx_ip_catalog_parent ON ip_catalog(parent_ip_id,status);
