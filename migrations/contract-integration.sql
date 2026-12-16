CREATE TABLE IF NOT EXISTS crm_contract_offer_sources (
 contract_id TEXT PRIMARY KEY REFERENCES crm_contracts(id),
 offer_id TEXT NOT NULL UNIQUE REFERENCES commercial_offers(id),
 offer_revision INTEGER NOT NULL,
 terms_snapshot TEXT NOT NULL,
 actor TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
