CREATE TABLE IF NOT EXISTS commercial_offer_events (
 id TEXT PRIMARY KEY,
 offer_id TEXT NOT NULL REFERENCES commercial_offers(id),
 revision INTEGER NOT NULL CHECK(revision>0),
 from_stage TEXT NOT NULL,
 to_stage TEXT NOT NULL,
 actor TEXT NOT NULL,
 note TEXT NOT NULL DEFAULT '',
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(offer_id,revision)
);
CREATE INDEX IF NOT EXISTS commercial_offer_events_offer_idx ON commercial_offer_events(offer_id,revision);
