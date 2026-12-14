CREATE TABLE IF NOT EXISTS commercial_offers (
 id TEXT PRIMARY KEY,
 opportunity_id TEXT NOT NULL REFERENCES crm_opportunities(id),
 title TEXT NOT NULL,
 offer_type TEXT NOT NULL CHECK(offer_type IN ('sale','license','distribution','coproduction','investment','service','other')),
 currency TEXT NOT NULL CHECK(length(currency)=3),
 amount_minor INTEGER NOT NULL CHECK(amount_minor>=0),
 territory TEXT NOT NULL DEFAULT '',
 rights_scope TEXT NOT NULL DEFAULT '',
 exclusivity TEXT NOT NULL DEFAULT 'unspecified' CHECK(exclusivity IN ('unspecified','exclusive','nonexclusive')),
 term_months INTEGER CHECK(term_months IS NULL OR term_months>0),
 royalty_bps INTEGER CHECK(royalty_bps IS NULL OR royalty_bps BETWEEN 0 AND 10000),
 payment_terms TEXT NOT NULL DEFAULT '',
 valid_until TEXT,
 stage TEXT NOT NULL DEFAULT 'draft' CHECK(stage IN ('draft','review','approved','sent','accepted','rejected','expired','withdrawn')),
 revision INTEGER NOT NULL DEFAULT 0,
 actor TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS commercial_offers_opportunity_idx ON commercial_offers(opportunity_id,stage,created_at);
