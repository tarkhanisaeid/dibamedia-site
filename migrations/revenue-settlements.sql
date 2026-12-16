CREATE TABLE IF NOT EXISTS crm_revenue_settlements (
 id TEXT PRIMARY KEY,
 share_id TEXT NOT NULL REFERENCES crm_revenue_shares(id),
 currency TEXT NOT NULL CHECK(length(currency)=3 AND currency=upper(currency)),
 amount_minor INTEGER NOT NULL CHECK(typeof(amount_minor)='integer' AND amount_minor BETWEEN 1 AND 9007199254740991),
 paid_on TEXT NOT NULL,
 reference TEXT NOT NULL CHECK(length(trim(reference)) BETWEEN 1 AND 2000),
 actor TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(share_id,currency,reference)
);
CREATE INDEX IF NOT EXISTS crm_revenue_settlements_share_idx ON crm_revenue_settlements(share_id,currency);
CREATE TABLE IF NOT EXISTS crm_revenue_settlement_reversals (
 settlement_id TEXT PRIMARY KEY REFERENCES crm_revenue_settlements(id),
 reason TEXT NOT NULL CHECK(length(trim(reason)) BETWEEN 1 AND 4000),
 actor TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
