-- Staging for internal imports. Existing CRM records are never overwritten.
CREATE TABLE IF NOT EXISTS import_batches (
 id TEXT PRIMARY KEY,
 kind TEXT NOT NULL CHECK(kind IN ('companies','works')),
 state TEXT NOT NULL CHECK(state IN ('review','applying','applied','discarded')),
 payload TEXT NOT NULL CHECK(json_valid(payload)),
 row_count INTEGER NOT NULL CHECK(row_count BETWEEN 1 AND 50),
 actor TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 applied_at TEXT
);
CREATE INDEX IF NOT EXISTS import_batches_created ON import_batches(created_at DESC);
