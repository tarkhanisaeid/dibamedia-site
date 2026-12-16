CREATE TABLE IF NOT EXISTS crm_sales_leads (
 id TEXT PRIMARY KEY,
 agent_id TEXT NOT NULL REFERENCES crm_sales_agents(id),
 company TEXT NOT NULL CHECK(length(trim(company)) BETWEEN 1 AND 180),
 contact TEXT NOT NULL DEFAULT '',
 description TEXT NOT NULL CHECK(length(trim(description)) BETWEEN 1 AND 4000),
 market TEXT NOT NULL CHECK(market IN ('domestic','international')),
 status TEXT NOT NULL DEFAULT 'review' CHECK(status IN ('review','approved','rejected')),
 opportunity_id TEXT UNIQUE REFERENCES crm_opportunities(id),
 review_note TEXT NOT NULL DEFAULT '',
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 reviewed_at TEXT,
 reviewed_by TEXT
);
CREATE INDEX IF NOT EXISTS crm_sales_leads_agent_idx ON crm_sales_leads(agent_id,status,created_at);
