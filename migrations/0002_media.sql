-- Additive migration: preserve all existing content and media metadata.
CREATE TABLE IF NOT EXISTS media_files (
 id TEXT PRIMARY KEY REFERENCES media(id),
 filename TEXT NOT NULL,
 data BLOB NOT NULL CHECK(length(data) BETWEEN 1 AND 1000000)
);
