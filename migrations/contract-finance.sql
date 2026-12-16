CREATE TABLE IF NOT EXISTS crm_contract_installments (
 id TEXT PRIMARY KEY,
 contract_id TEXT NOT NULL REFERENCES crm_contracts(id),
 title TEXT NOT NULL CHECK(length(trim(title)) BETWEEN 1 AND 180),
 direction TEXT NOT NULL CHECK(direction IN ('receivable','payable')),
 currency TEXT NOT NULL CHECK(length(currency)=3 AND currency=upper(currency)),
 amount_minor INTEGER NOT NULL CHECK(typeof(amount_minor)='integer' AND amount_minor BETWEEN 1 AND 9007199254740991),
 due_on TEXT NOT NULL,
 notes TEXT NOT NULL DEFAULT '',
 actor TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS crm_contract_installments_due_idx ON crm_contract_installments(contract_id,due_on);
CREATE TABLE IF NOT EXISTS crm_contract_payments (
 id TEXT PRIMARY KEY,
 installment_id TEXT NOT NULL REFERENCES crm_contract_installments(id),
 amount_minor INTEGER NOT NULL CHECK(typeof(amount_minor)='integer' AND amount_minor BETWEEN 1 AND 9007199254740991),
 paid_on TEXT NOT NULL,
 method TEXT NOT NULL CHECK(method IN ('bank','cash','other')),
 reference TEXT NOT NULL CHECK(length(trim(reference)) BETWEEN 1 AND 2000),
 actor TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(installment_id,reference)
);
CREATE INDEX IF NOT EXISTS crm_contract_payments_installment_idx ON crm_contract_payments(installment_id,paid_on);
CREATE TABLE IF NOT EXISTS crm_contract_payment_reversals (
 payment_id TEXT PRIMARY KEY REFERENCES crm_contract_payments(id),
 reason TEXT NOT NULL CHECK(length(trim(reason)) BETWEEN 1 AND 4000),
 actor TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
