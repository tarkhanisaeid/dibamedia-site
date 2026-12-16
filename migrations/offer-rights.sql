CREATE TABLE IF NOT EXISTS commercial_offer_rights (
 offer_id TEXT NOT NULL REFERENCES commercial_offers(id),
 grant_id TEXT NOT NULL REFERENCES ip_rights_grants(id),
 actor TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(offer_id,grant_id)
);
CREATE INDEX IF NOT EXISTS commercial_offer_rights_grant_idx ON commercial_offer_rights(grant_id);
