import {recordId} from './operations.js';
export const dealEventTypes={meeting:'جلسه',call:'تماس',proposal:'پیشنهاد',followup:'پیگیری',note:'یادداشت'};
export const dealSchema=[
 "CREATE TABLE IF NOT EXISTS deal_events (id TEXT PRIMARY KEY, opportunity_id TEXT NOT NULL REFERENCES crm_opportunities(id), kind TEXT NOT NULL CHECK(kind IN ('meeting','call','proposal','followup','note')), subject TEXT NOT NULL, body TEXT NOT NULL DEFAULT '', actor TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
 "CREATE INDEX IF NOT EXISTS deal_events_opportunity_idx ON deal_events(opportunity_id,created_at,id)"
];
export async function listDealEvents(db,id){
 if(!recordId(id))throw new TypeError('Invalid opportunity');
 return (await db.prepare('SELECT id,kind,subject,body,actor,created_at FROM deal_events WHERE opportunity_id=? ORDER BY created_at DESC,id DESC LIMIT 100').bind(id).all()).results;
}
export async function addDealEvent(db,data,actor){
 if(actor?.role!=='admin'||typeof actor.email!=='string')throw new TypeError('Admin required');
 const {opportunity_id:id,kind}=data;
 const subject=typeof data.subject==='string'?data.subject.trim():'';
 const body=typeof data.body==='string'?data.body.trim():'';
 if(!recordId(id)||!Object.hasOwn(dealEventTypes,kind)||!subject||subject.length>180||body.length>6000||typeof data.body!=='string')throw new TypeError('Invalid event');
 const event=crypto.randomUUID();
 const result=await db.prepare('INSERT INTO deal_events(id,opportunity_id,kind,subject,body,actor) SELECT ?,id,?,?,?,? FROM crm_opportunities WHERE id=?').bind(event,kind,subject,body,actor.email,id).run();
 return {id:event,saved:result.meta.changes===1};
}
