import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
// In-memory SQLite with the existing production D1 schema and a D1-compatible
// prepared statement/batch adapter. No remote database data is modified.
export function setup(){
 const sql=new DatabaseSync(':memory:');
 sql.exec(`
  PRAGMA foreign_keys=ON;
  CREATE TABLE content(id TEXT PRIMARY KEY,locale TEXT NOT NULL CHECK(locale IN ('fa','en')),section TEXT NOT NULL,draft TEXT NOT NULL CHECK(json_valid(draft)),published TEXT CHECK(published IS NULL OR json_valid(published)),revision INTEGER NOT NULL DEFAULT 0,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,UNIQUE(locale,section));
  CREATE TABLE revisions(id INTEGER PRIMARY KEY AUTOINCREMENT,content_id TEXT NOT NULL REFERENCES content(id),revision INTEGER NOT NULL,snapshot TEXT NOT NULL CHECK(json_valid(snapshot)),actor TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,UNIQUE(content_id,revision));
  CREATE TABLE media(id TEXT PRIMARY KEY,object_key TEXT NOT NULL UNIQUE,mime TEXT NOT NULL,bytes INTEGER NOT NULL CHECK(bytes>0),alt_fa TEXT NOT NULL DEFAULT '',alt_en TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
  CREATE TABLE media_files(id TEXT PRIMARY KEY REFERENCES media(id),filename TEXT NOT NULL,data BLOB NOT NULL);
  CREATE TABLE audit_log(id INTEGER PRIMARY KEY AUTOINCREMENT,actor TEXT NOT NULL,action TEXT NOT NULL,target TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
 `);
 sql.exec(readFileSync(new URL('../migrations/0003_operations.sql',import.meta.url),'utf8'));
 sql.exec(readFileSync(new URL('../migrations/0004_crm.sql',import.meta.url),'utf8'));
 sql.exec(readFileSync(new URL('../migrations/009_ip_catalog.sql',import.meta.url),'utf8'));
 sql.exec(readFileSync(new URL('../migrations/010_ip_dossier.sql',import.meta.url),'utf8'));
 sql.exec(readFileSync(new URL('../migrations/011_member_profiles.sql',import.meta.url),'utf8'));
 sql.exec(readFileSync(new URL('../migrations/012_commercial_matches.sql',import.meta.url),'utf8'));
 sql.exec(readFileSync(new URL('../migrations/013_bulk_import.sql',import.meta.url),'utf8'));
 sql.exec(readFileSync(new URL('../migrations/014_member_portal.sql',import.meta.url),'utf8'));
 sql.exec(readFileSync(new URL('../migrations/015_buyer_portal.sql',import.meta.url),'utf8'));
 sql.exec(readFileSync(new URL('../migrations/deal-room.sql',import.meta.url),'utf8'));
 sql.exec(readFileSync(new URL('../migrations/commercial-offers.sql',import.meta.url),'utf8'));
 sql.exec(readFileSync(new URL('../migrations/offer-lifecycle.sql',import.meta.url),'utf8'));
 sql.exec(readFileSync(new URL('../migrations/ip-rights.sql',import.meta.url),'utf8'));
 sql.exec(readFileSync(new URL('../migrations/offer-rights.sql',import.meta.url),'utf8'));
 sql.exec(readFileSync(new URL('../migrations/contract-integration.sql',import.meta.url),'utf8'));
 sql.exec(readFileSync(new URL('../migrations/contract-legal.sql',import.meta.url),'utf8'));
 sql.exec(readFileSync(new URL('../migrations/contract-documents.sql',import.meta.url),'utf8'));
 sql.exec(readFileSync(new URL('../migrations/contract-lifecycle.sql',import.meta.url),'utf8'));
 sql.exec(readFileSync(new URL('../migrations/contract-obligations.sql',import.meta.url),'utf8'));
 sql.exec(readFileSync(new URL('../migrations/contract-finance.sql',import.meta.url),'utf8'));
 sql.exec(readFileSync(new URL('../migrations/revenue-sharing.sql',import.meta.url),'utf8'));
 sql.exec(readFileSync(new URL('../migrations/revenue-settlements.sql',import.meta.url),'utf8'));
 sql.exec(readFileSync(new URL('../migrations/sales-network.sql',import.meta.url),'utf8'));
 sql.exec(readFileSync(new URL('../migrations/sales-leads.sql',import.meta.url),'utf8'));
 sql.exec(readFileSync(new URL('../migrations/consortium-documents.sql',import.meta.url),'utf8'));
 sql.exec(readFileSync(new URL('../migrations/membership-intake.sql',import.meta.url),'utf8'));
 sql.exec(readFileSync(new URL('../migrations/membership-completion.sql',import.meta.url),'utf8'));
 sql.exec(readFileSync(new URL('../migrations/membership-evidence.sql',import.meta.url),'utf8'));
 sql.exec(readFileSync(new URL('../migrations/membership-activation.sql',import.meta.url),'utf8'));
 sql.exec(readFileSync(new URL('../migrations/home-showcase.sql',import.meta.url),'utf8'));
 const db={
  prepare(query){const bind=(...args)=>{const params=args.map(v=>v instanceof ArrayBuffer?new Uint8Array(v):v);return ({
    run:async()=>/^\s*SELECT\b/i.test(query)?{success:true,results:sql.prepare(query).all(...params),meta:{changes:0}}:({success:true,meta:{changes:Number(sql.prepare(query).run(...params).changes)}}),
    all:async()=>({results:sql.prepare(query).all(...params)}),
    first:async()=>sql.prepare(query).get(...params)??null
  });};return {...bind(),bind};},
  async batch(statements){sql.exec('BEGIN');try{const results=[];for(const s of statements)results.push(await s.run());sql.exec('COMMIT');return results;}catch(e){sql.exec('ROLLBACK');throw e;}}
 };
 return {db,sql};
}
