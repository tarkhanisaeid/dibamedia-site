import {DatabaseSync} from 'node:sqlite';
// In-memory SQLite with the existing production D1 schema and a D1-compatible
// prepared statement/batch adapter. No remote database data is modified.
export function setup(){
 const sql=new DatabaseSync(':memory:');
 sql.exec(`
  PRAGMA foreign_keys=ON;
  CREATE TABLE content(id TEXT PRIMARY KEY,locale TEXT NOT NULL CHECK(locale IN ('fa','en')),section TEXT NOT NULL,draft TEXT NOT NULL CHECK(json_valid(draft)),published TEXT CHECK(published IS NULL OR json_valid(published)),revision INTEGER NOT NULL DEFAULT 0,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,UNIQUE(locale,section));
  CREATE TABLE revisions(id INTEGER PRIMARY KEY AUTOINCREMENT,content_id TEXT NOT NULL REFERENCES content(id),revision INTEGER NOT NULL,snapshot TEXT NOT NULL CHECK(json_valid(snapshot)),actor TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,UNIQUE(content_id,revision));
  CREATE TABLE media(id TEXT PRIMARY KEY);
  CREATE TABLE audit_log(id INTEGER PRIMARY KEY AUTOINCREMENT,actor TEXT NOT NULL,action TEXT NOT NULL,target TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
 `);
 const db={
  prepare(query){const bind=(...params)=>({
    run:async()=>/^\s*SELECT\b/i.test(query)?{success:true,results:sql.prepare(query).all(...params),meta:{changes:0}}:({success:true,meta:{changes:Number(sql.prepare(query).run(...params).changes)}}),
    all:async()=>({results:sql.prepare(query).all(...params)}),
    first:async()=>sql.prepare(query).get(...params)??null
  });return {...bind(),bind};},
  async batch(statements){sql.exec('BEGIN');try{const results=[];for(const s of statements)results.push(await s.run());sql.exec('COMMIT');return results;}catch(e){sql.exec('ROLLBACK');throw e;}}
 };
 return {db,sql};
}
