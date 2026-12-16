CREATE TABLE IF NOT EXISTS consortium_documents (
 id TEXT PRIMARY KEY, category TEXT NOT NULL CHECK(category IN ('charter','membership','cooperation','rights','forms','other')),
 locale TEXT NOT NULL CHECK(locale IN ('fa','en')), title TEXT NOT NULL, body TEXT NOT NULL, file_url TEXT NOT NULL DEFAULT '',
 version INTEGER NOT NULL CHECK(version>0), status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published','withdrawn')),
 actor TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, published_at TEXT,
 UNIQUE(category,locale,version)
);
CREATE UNIQUE INDEX IF NOT EXISTS consortium_documents_current ON consortium_documents(category,locale) WHERE status='published';
