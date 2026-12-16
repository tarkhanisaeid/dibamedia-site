CREATE TABLE IF NOT EXISTS crm_contract_legal (
 contract_id TEXT PRIMARY KEY REFERENCES crm_contracts(id),
 party_a TEXT NOT NULL DEFAULT '',
 party_b TEXT NOT NULL DEFAULT '',
 governing_law TEXT NOT NULL DEFAULT '',
 terms_fa TEXT NOT NULL DEFAULT '',
 terms_en TEXT NOT NULL DEFAULT '',
 actor TEXT NOT NULL,
 revision INTEGER NOT NULL DEFAULT 0,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
