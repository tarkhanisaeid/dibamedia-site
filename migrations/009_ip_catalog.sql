-- Additive migration; no existing records are modified.
CREATE TABLE IF NOT EXISTS ip_catalog (
 id TEXT PRIMARY KEY,
 slug TEXT NOT NULL UNIQUE,
 title_fa TEXT NOT NULL DEFAULT '',
 title_en TEXT NOT NULL DEFAULT '',
 description_fa TEXT NOT NULL DEFAULT '',
 description_en TEXT NOT NULL DEFAULT '',
 category TEXT NOT NULL CHECK(category IN ('animation','game','character','film','publishing','merchandise','other')),
 genre TEXT NOT NULL DEFAULT '',
 audience TEXT NOT NULL DEFAULT '',
 readiness TEXT NOT NULL DEFAULT '',
 rights_fa TEXT NOT NULL DEFAULT '',
 rights_en TEXT NOT NULL DEFAULT '',
 markets TEXT NOT NULL DEFAULT '',
 cooperation TEXT NOT NULL DEFAULT '',
 poster_media_id TEXT,
 partner_id TEXT REFERENCES crm_partners(id),
 project_id TEXT REFERENCES crm_projects(id),
 status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published','archived')),
 revision INTEGER NOT NULL DEFAULT 0,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK(status <> 'published' OR (length(trim(title_fa)) > 0 AND length(trim(title_en)) > 0))
);
CREATE INDEX IF NOT EXISTS idx_ip_catalog_public ON ip_catalog(status,category,updated_at);
CREATE TABLE IF NOT EXISTS ip_catalog_private (
 ip_id TEXT PRIMARY KEY REFERENCES ip_catalog(id),
 internal_notes TEXT NOT NULL DEFAULT '',
 restricted_dossier TEXT NOT NULL DEFAULT ''
);
