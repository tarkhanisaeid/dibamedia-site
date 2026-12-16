CREATE TABLE IF NOT EXISTS home_showcase (
 id TEXT PRIMARY KEY,
 locale TEXT NOT NULL CHECK(locale IN ('fa','en')),
 title TEXT NOT NULL,
 media_id TEXT NOT NULL,
 destination TEXT NOT NULL,
 position INTEGER NOT NULL DEFAULT 0 CHECK(position BETWEEN 0 AND 999),
 status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published','withdrawn')),
 actor TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS home_showcase_public ON home_showcase(locale,status,position,id);
