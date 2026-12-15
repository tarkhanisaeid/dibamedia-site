CREATE TABLE IF NOT EXISTS ip_rights_grants (
 id TEXT PRIMARY KEY,
 ip_id TEXT NOT NULL REFERENCES ip_catalog(id),
 opportunity_id TEXT REFERENCES crm_opportunities(id),
 right_type TEXT NOT NULL CHECK(right_type IN ('broadcast','digital','adaptation','publishing','merchandise','advertising','localization','events','other')),
 territory TEXT NOT NULL CHECK(length(territory)=2 OR territory='WORLD'),
 exclusivity TEXT NOT NULL CHECK(exclusivity IN ('exclusive','nonexclusive')),
 licensee TEXT NOT NULL CHECK(length(trim(licensee))>0),
 starts_on TEXT NOT NULL,
 ends_on TEXT NOT NULL CHECK(ends_on>=starts_on),
 status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','active','ended','cancelled')),
 notes TEXT NOT NULL DEFAULT '',
 actor TEXT NOT NULL,
 revision INTEGER NOT NULL DEFAULT 0,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS ip_rights_grants_scope_idx ON ip_rights_grants(ip_id,right_type,status,territory,starts_on,ends_on);
