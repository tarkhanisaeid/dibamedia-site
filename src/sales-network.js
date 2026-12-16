import {recordId} from './operations.js';
function guard(actor,id){if(actor?.role!=='admin'||typeof actor.email!=='string'||!recordId(id))throw new TypeError('Invalid access');}
function bps(v){if(!/^\d+$/.test(String(v))||Number(v)>10000)throw new TypeError('Invalid commission');return Number(v);}
function clean(v,max){const s=String(v??'').trim();if(s.length>max)throw new TypeError('Invalid text');return s;}
export async function createAgent(db,d,actor){
 guard(actor,d.partner_id);
 if(!['domestic','international','both'].includes(d.market))throw new TypeError('Invalid market');
 const id=crypto.randomUUID();
 const r=await db.prepare("INSERT INTO crm_sales_agents(id,partner_id,market,territory,commission_bps,notes,actor) SELECT ?,id,?,?,?,?,? FROM crm_partners WHERE id=? AND stage IN ('prospect','active') AND NOT EXISTS(SELECT 1 FROM crm_sales_agents WHERE partner_id=?)").bind(id,d.market,clean(d.territory,500),bps(d.commission_bps),clean(d.notes,4000),actor.email,d.partner_id,d.partner_id).run();
 return {id,saved:r.meta.changes===1};
}
export async function createReferral(db,d,actor){
 guard(actor,d.agent_id);guard(actor,d.opportunity_id);
 const id=crypto.randomUUID();
 const r=await db.prepare("INSERT INTO crm_sales_referrals(id,agent_id,opportunity_id,commission_bps,note,actor) SELECT ?,a.id,o.id,a.commission_bps,?,? FROM crm_sales_agents a JOIN crm_partners p ON p.id=a.partner_id JOIN crm_opportunities o ON o.id=? WHERE a.id=? AND a.status='active' AND p.stage='active' AND (a.market='both' OR a.market=o.market) AND o.stage IN ('identified','qualified','proposal','negotiation') AND NOT EXISTS(SELECT 1 FROM crm_sales_referrals WHERE opportunity_id=o.id)").bind(id,clean(d.note,4000),actor.email,d.opportunity_id,d.agent_id).run();
 return {id,saved:r.meta.changes===1};
}
const transitions={agent:{draft:['active','retired'],active:['suspended','retired'],suspended:['active','retired']},referral:{review:['approved','rejected']}};
export async function transitionSales(db,d,actor){
 guard(actor,d.id);
 const type=d.type,from=d.from_status,to=d.to_status,rev=Number(d.revision),note=clean(d.note,4000);
 if(!transitions[type]?.[from]?.includes(to)||!/^\d+$/.test(String(d.revision))||!Number.isSafeInteger(rev)||(['rejected','suspended','retired'].includes(to)&&!note))throw new TypeError('Invalid transition');
 const table=type==='agent'?'crm_sales_agents':'crm_sales_referrals';
 const condition=type==='agent'&&to==='active'?" AND EXISTS(SELECT 1 FROM crm_partners p WHERE p.id=crm_sales_agents.partner_id AND p.stage='active')":type==='referral'&&to==='approved'?" AND EXISTS(SELECT 1 FROM crm_sales_agents a JOIN crm_partners p ON p.id=a.partner_id WHERE a.id=crm_sales_referrals.agent_id AND a.status='active' AND p.stage='active')":"";
 const r=await db.batch([
 db.prepare("UPDATE "+table+" SET status=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status=? AND revision=?"+condition).bind(to,d.id,from,rev),
 db.prepare("INSERT INTO crm_sales_events(id,entity_type,entity_id,revision,from_status,to_status,actor,note) SELECT ?,?,id,revision,?,?,?,? FROM "+table+" WHERE id=? AND changes()=1").bind(crypto.randomUUID(),type,from,to,actor.email,note,d.id)
 ]);
 return {saved:r[0].meta.changes===1};
}
export async function listSales(db,actor){
 if(actor?.role!=='admin')throw new TypeError('Invalid access');
 const agents=(await db.prepare("SELECT a.*,p.title AS partner_title FROM crm_sales_agents a JOIN crm_partners p ON p.id=a.partner_id ORDER BY p.title LIMIT 500").all()).results;
 const referrals=(await db.prepare("SELECT r.*,p.title AS partner_title,o.title AS opportunity_title,o.stage AS opportunity_stage FROM crm_sales_referrals r JOIN crm_sales_agents a ON a.id=r.agent_id JOIN crm_partners p ON p.id=a.partner_id JOIN crm_opportunities o ON o.id=r.opportunity_id ORDER BY r.created_at DESC LIMIT 500").all()).results;
 return {agents,referrals};
}
