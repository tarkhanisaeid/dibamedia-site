CREATE TABLE IF NOT EXISTS crm_contract_obligations (
 id TEXT PRIMARY KEY,
 contract_id TEXT NOT NULL REFERENCES crm_contracts(id),
 title TEXT NOT NULL CHECK(length(trim(title)) BETWEEN 1 AND 180),
 responsible_party TEXT NOT NULL CHECK(responsible_party IN ('party_a','party_b','both')),
 kind TEXT NOT NULL CHECK(kind IN ('delivery','approval','reporting','payment','rights','other')),
 due_on TEXT NOT NULL,
 description TEXT NOT NULL DEFAULT '',
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','in_progress','fulfilled','waived','cancelled')),
 evidence_reference TEXT NOT NULL DEFAULT '',
 actor TEXT NOT NULL,
 revision INTEGER NOT NULL DEFAULT 0,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS crm_contract_obligations_due_idx ON crm_contract_obligations(contract_id,status,due_on);
CREATE TABLE IF NOT EXISTS crm_contract_obligation_events (
 id TEXT PRIMARY KEY,
 obligation_id TEXT NOT NULL REFERENCES crm_contract_obligations(id),
 revision INTEGER NOT NULL CHECK(revision>0),
 from_status TEXT NOT NULL,
 to_status TEXT NOT NULL,
 note TEXT NOT NULL DEFAULT '',
 actor TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(obligation_id,revision)
);
