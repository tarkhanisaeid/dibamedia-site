CREATE TABLE IF NOT EXISTS crm_contract_events (
 id TEXT PRIMARY KEY,
 contract_id TEXT NOT NULL REFERENCES crm_contracts(id),
 revision INTEGER NOT NULL,
 from_stage TEXT NOT NULL,
 to_stage TEXT NOT NULL,
 actor TEXT NOT NULL,
 note TEXT NOT NULL DEFAULT '',
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(contract_id,revision)
);
