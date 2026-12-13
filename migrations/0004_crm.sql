CREATE TABLE IF NOT EXISTS crm_projects (
 id TEXT PRIMARY KEY, inquiry_id TEXT UNIQUE REFERENCES inquiries(id), title TEXT NOT NULL,
 market TEXT NOT NULL CHECK(market IN ('domestic','international','both','unsure')),
 asset TEXT NOT NULL, service TEXT NOT NULL, owner TEXT NOT NULL DEFAULT '',
 stage TEXT NOT NULL CHECK(stage IN ('assessment','planning','active','onhold','completed','closed')),
 notes TEXT NOT NULL DEFAULT '', revision INTEGER NOT NULL DEFAULT 0,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS crm_partners (
 id TEXT PRIMARY KEY, title TEXT NOT NULL, kind TEXT NOT NULL,
 market TEXT NOT NULL CHECK(market IN ('domestic','international','both','unsure')),
 country TEXT NOT NULL DEFAULT '', contact_name TEXT NOT NULL DEFAULT '', email TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '',
 stage TEXT NOT NULL CHECK(stage IN ('prospect','active','onhold','archived')),
 notes TEXT NOT NULL DEFAULT '', revision INTEGER NOT NULL DEFAULT 0,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS crm_opportunities (
 id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES crm_projects(id), partner_id TEXT REFERENCES crm_partners(id),
 title TEXT NOT NULL, market TEXT NOT NULL CHECK(market IN ('domestic','international','both','unsure')), kind TEXT NOT NULL,
 stage TEXT NOT NULL CHECK(stage IN ('identified','qualified','proposal','negotiation','won','lost','onhold')),
 amount TEXT NOT NULL DEFAULT '', currency TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '', revision INTEGER NOT NULL DEFAULT 0,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS crm_contracts (
 id TEXT PRIMARY KEY, opportunity_id TEXT NOT NULL REFERENCES crm_opportunities(id), title TEXT NOT NULL,
 reference_no TEXT NOT NULL DEFAULT '', stage TEXT NOT NULL CHECK(stage IN ('draft','review','signed','in_execution','completed','cancelled')),
 signed_on TEXT NOT NULL DEFAULT '', start_on TEXT NOT NULL DEFAULT '', end_on TEXT NOT NULL DEFAULT '',
 amount TEXT NOT NULL DEFAULT '', currency TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '', revision INTEGER NOT NULL DEFAULT 0,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS crm_tasks (
 id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES crm_projects(id), opportunity_id TEXT REFERENCES crm_opportunities(id),
 title TEXT NOT NULL, owner TEXT NOT NULL DEFAULT '', due_on TEXT NOT NULL DEFAULT '',
 priority TEXT NOT NULL CHECK(priority IN ('low','normal','high')),
 stage TEXT NOT NULL CHECK(stage IN ('todo','doing','done','cancelled')),
 notes TEXT NOT NULL DEFAULT '', revision INTEGER NOT NULL DEFAULT 0,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS crm_events (
 id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, record_id TEXT NOT NULL,
 stage TEXT NOT NULL, action TEXT NOT NULL, actor TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS crm_projects_stage ON crm_projects(stage);
CREATE INDEX IF NOT EXISTS crm_opp_project ON crm_opportunities(project_id);
CREATE INDEX IF NOT EXISTS crm_opp_partner ON crm_opportunities(partner_id);
CREATE INDEX IF NOT EXISTS crm_contract_opp ON crm_contracts(opportunity_id);
CREATE INDEX IF NOT EXISTS crm_task_project ON crm_tasks(project_id);
CREATE INDEX IF NOT EXISTS crm_task_due ON crm_tasks(stage,due_on);
CREATE INDEX IF NOT EXISTS crm_events_record ON crm_events(kind,record_id,id);
CREATE TABLE IF NOT EXISTS tracking_rate (day TEXT NOT NULL, fingerprint TEXT NOT NULL, count INTEGER NOT NULL, PRIMARY KEY(day,fingerprint));
