CREATE TABLE IF NOT EXISTS crm_sales_agents (
 id TEXT PRIMARY KEY,
 partner_id TEXT NOT NULL UNIQUE REFERENCES crm_partners(id),
 status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','active','suspended','retired')),
 market TEXT NOT NULL CHECK(market IN ('domestic','international','both')),
 territory TEXT NOT NULL DEFAULT '',
 commission_bps INTEGER NOT NULL DEFAULT 0 CHECK(typeof(commission_bps)='integer' AND commission_bps BETWEEN 0 AND 10000),
 notes TEXT NOT NULL DEFAULT '',
 actor TEXT NOT NULL,
 revision INTEGER NOT NULL DEFAULT 0,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS crm_sales_referrals (
 id TEXT PRIMARY KEY,
 agent_id TEXT NOT NULL REFERENCES crm_sales_agents(id),
 opportunity_id TEXT NOT NULL UNIQUE REFERENCES crm_opportunities(id),
 status TEXT NOT NULL DEFAULT 'review' CHECK(status IN ('review','approved','rejected')),
 commission_bps INTEGER NOT NULL CHECK(typeof(commission_bps)='integer' AND commission_bps BETWEEN 0 AND 10000),
 note TEXT NOT NULL DEFAULT '',
 actor TEXT NOT NULL,
 revision INTEGER NOT NULL DEFAULT 0,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS crm_sales_referrals_agent_idx ON crm_sales_referrals(agent_id,status);
CREATE TABLE IF NOT EXISTS crm_sales_events (
 id TEXT PRIMARY KEY,
 entity_type TEXT NOT NULL CHECK(entity_type IN ('agent','referral')),
 entity_id TEXT NOT NULL,
 revision INTEGER NOT NULL,
 from_status TEXT NOT NULL,
 to_status TEXT NOT NULL,
 actor TEXT NOT NULL,
 note TEXT NOT NULL DEFAULT '',
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(entity_type,entity_id,revision)
);
