CREATE TABLE IF NOT EXISTS crm_revenue_plans (
 id TEXT PRIMARY KEY,
 contract_id TEXT NOT NULL REFERENCES crm_contracts(id),
 version INTEGER NOT NULL CHECK(version>0),
 status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','active','retired')),
 actor TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(contract_id,version)
);
CREATE UNIQUE INDEX IF NOT EXISTS crm_revenue_one_active_idx ON crm_revenue_plans(contract_id) WHERE status='active';
CREATE TABLE IF NOT EXISTS crm_revenue_shares (
 id TEXT PRIMARY KEY,
 plan_id TEXT NOT NULL REFERENCES crm_revenue_plans(id),
 beneficiary TEXT NOT NULL CHECK(length(trim(beneficiary)) BETWEEN 1 AND 500),
 partner_id TEXT REFERENCES crm_partners(id),
 role TEXT NOT NULL CHECK(role IN ('owner','dibamedia','partner','agent','other')),
 share_bps INTEGER NOT NULL CHECK(typeof(share_bps)='integer' AND share_bps BETWEEN 1 AND 10000),
 actor TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS crm_revenue_allocations (
 id TEXT PRIMARY KEY,
 payment_id TEXT NOT NULL REFERENCES crm_contract_payments(id),
 share_id TEXT NOT NULL REFERENCES crm_revenue_shares(id),
 currency TEXT NOT NULL CHECK(length(currency)=3),
 amount_minor INTEGER NOT NULL CHECK(typeof(amount_minor)='integer' AND amount_minor BETWEEN 0 AND 9007199254740991),
 actor TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(payment_id,share_id)
);
CREATE INDEX IF NOT EXISTS crm_revenue_allocations_share_idx ON crm_revenue_allocations(share_id);
