CREATE TABLE IF NOT EXISTS crm_contract_documents (
 id TEXT PRIMARY KEY,
 contract_id TEXT NOT NULL REFERENCES crm_contracts(id),
 kind TEXT NOT NULL CHECK(kind IN ('draft','signed','nda','ownership','annex','other')),
 title TEXT NOT NULL,
 reference TEXT NOT NULL,
 version_label TEXT NOT NULL DEFAULT '',
 actor TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS crm_contract_documents_contract_idx ON crm_contract_documents(contract_id,created_at);
