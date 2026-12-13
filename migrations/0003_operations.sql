-- Additive: operational intake, internal pipeline and bilingual public updates.
CREATE TABLE IF NOT EXISTS inquiries (
 id TEXT PRIMARY KEY, locale TEXT NOT NULL CHECK(locale IN ('fa','en')),
 name TEXT NOT NULL, organization TEXT NOT NULL, email TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '',
 asset TEXT NOT NULL, market TEXT NOT NULL CHECK(market IN ('domestic','international','both','unsure')),
 service TEXT NOT NULL, rights TEXT NOT NULL, description TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'new' CHECK(status IN ('new','review','qualified','negotiation','closed','declined')),
 notes TEXT NOT NULL DEFAULT '', revision INTEGER NOT NULL DEFAULT 0,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS inquiries_status_created ON inquiries(status,created_at DESC);
CREATE TABLE IF NOT EXISTS inquiry_rate (
 day TEXT NOT NULL, fingerprint TEXT NOT NULL, count INTEGER NOT NULL,
 PRIMARY KEY(day,fingerprint)
);
CREATE TABLE IF NOT EXISTS inquiry_events (
 id INTEGER PRIMARY KEY AUTOINCREMENT, inquiry_id TEXT NOT NULL REFERENCES inquiries(id),
 status TEXT NOT NULL, actor TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS site_updates (
 id TEXT PRIMARY KEY, draft TEXT NOT NULL CHECK(json_valid(draft)),
 published TEXT CHECK(published IS NULL OR json_valid(published)),
 revision INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 published_at TEXT, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
