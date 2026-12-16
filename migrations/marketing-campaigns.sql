CREATE TABLE IF NOT EXISTS crm_marketing_campaigns (
 id TEXT PRIMARY KEY,
 title TEXT NOT NULL CHECK(length(trim(title)) BETWEEN 1 AND 180),
 market TEXT NOT NULL CHECK(market IN ('domestic','international','both')),
 objective TEXT NOT NULL CHECK(objective IN ('awareness','leads','sales','membership','event','other')),
 audience TEXT NOT NULL DEFAULT '',
 owner TEXT NOT NULL DEFAULT '',
 starts_on TEXT NOT NULL,
 ends_on TEXT NOT NULL CHECK(ends_on>=starts_on),
 status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','planned','active','paused','completed','cancelled')),
 actor TEXT NOT NULL,
 revision INTEGER NOT NULL DEFAULT 0,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS crm_marketing_assets (
 campaign_id TEXT NOT NULL REFERENCES crm_marketing_campaigns(id),
 ip_id TEXT NOT NULL REFERENCES ip_catalog(id),
 PRIMARY KEY(campaign_id,ip_id)
);
CREATE TABLE IF NOT EXISTS crm_marketing_content (
 id TEXT PRIMARY KEY,
 campaign_id TEXT NOT NULL REFERENCES crm_marketing_campaigns(id),
 channel TEXT NOT NULL CHECK(channel IN ('website','instagram','linkedin','email','telegram','bale','rubika','event','other')),
 title TEXT NOT NULL,
 scheduled_on TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','review','approved','published','cancelled')),
 reference TEXT NOT NULL DEFAULT '',
 actor TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS crm_marketing_costs (
 id TEXT PRIMARY KEY,
 campaign_id TEXT NOT NULL REFERENCES crm_marketing_campaigns(id),
 kind TEXT NOT NULL CHECK(kind IN ('budget','expense')),
 currency TEXT NOT NULL CHECK(length(currency)=3 AND currency=upper(currency)),
 amount_minor INTEGER NOT NULL CHECK(typeof(amount_minor)='integer' AND amount_minor BETWEEN 1 AND 9007199254740991),
 reference TEXT NOT NULL,
 actor TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS crm_marketing_attribution (
 campaign_id TEXT NOT NULL REFERENCES crm_marketing_campaigns(id),
 opportunity_id TEXT NOT NULL UNIQUE REFERENCES crm_opportunities(id),
 actor TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(campaign_id,opportunity_id)
);
CREATE INDEX IF NOT EXISTS crm_marketing_content_campaign_idx ON crm_marketing_content(campaign_id,scheduled_on);
CREATE INDEX IF NOT EXISTS crm_marketing_cost_campaign_idx ON crm_marketing_costs(campaign_id,currency);
