import {recordId} from './operations.js';
export const obligationKinds=['delivery','approval','reporting','payment','rights','other'];
export const obligationTransitions={pending:['in_progress','fulfilled','waived','cancelled'],in_progress:['pending','fulfilled','waived','cancelled'],fulfilled:[],waived:[],cancelled:[]};
function guard(actor,id){if(actor?.role!=='admin'||typeof actor.email!=='string'||!recordId(id))throw new TypeError('Invalid access');}
function clean(v,max){const s=String(v??'').trim();if(s.length>max)throw new TypeError('Field too long');return s;}
function date(v){if(!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v)throw new TypeError('Invalid date');return v;}
export async function createObligation(db,d,actor){
 guard(actor,d.contract_id);
 const title=clean(d.title,180),description=clean(d.description,6000),due=date(d.due_on);
 if(!title||!obligationKinds.includes(d.kind)||!['party_a','party_b','both'].includes(d.responsible_party))throw new TypeError('Invalid obligation');
 const id=crypto.randomUUID();
 const r=await db.prepare("INSERT INTO crm_contract_obligations(id,contract_id,title,responsible_party,kind,due_on,description,actor) SELECT ?,id,?,?,?,?,?,? FROM crm_contracts WHERE id=? AND stage IN ('draft','review','signed','in_execution')").bind(id,title,d.responsible_party,d.kind,due,description,actor.email,d.contract_id).run();
 return {id,saved:r.meta.changes===1};
}
export async function listObligations(db,id,actor){
 guard(actor,id);
 return (await db.prepare("SELECT *, CASE WHEN status IN ('pending','in_progress') AND due_on<date('now') THEN 1 ELSE 0 END AS overdue FROM crm_contract_obligations WHERE contract_id=? ORDER BY due_on,id LIMIT 200").bind(id).all()).results;
}
export async function transitionObligation(db,d,actor){
 guard(actor,d.id);
 const rev=Number(d.revision),note=clean(d.note,4000),evidence=clean(d.evidence_reference,2000);
 if(!/^\d+$/.test(String(d.revision))||!Number.isSafeInteger(rev)||rev>=Number.MAX_SAFE_INTEGER||!obligationTransitions[d.from_status]?.includes(d.to_status))throw new TypeError('Invalid transition');
 if(['waived','cancelled'].includes(d.to_status)&&!note)throw new TypeError('Reason required');
 if(d.to_status==='fulfilled'&&!evidence)throw new TypeError('Evidence required');
 const event=crypto.randomUUID();
 const results=await db.batch([
 db.prepare("INSERT INTO crm_contract_obligation_events(id,obligation_id,revision,from_status,to_status,note,actor) SELECT ?,o.id,o.revision+1,o.status,?,?,? FROM crm_contract_obligations o JOIN crm_contracts c ON c.id=o.contract_id WHERE o.id=? AND o.revision=? AND o.status=? AND c.stage IN ('signed','in_execution')").bind(event,d.to_status,note,actor.email,d.id,rev,d.from_status),
 db.prepare("UPDATE crm_contract_obligations SET status=?,evidence_reference=?,actor=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND EXISTS(SELECT 1 FROM crm_contract_obligation_events WHERE id=? AND obligation_id=crm_contract_obligations.id)").bind(d.to_status,evidence,actor.email,d.id,event)
 ]);
 return {saved:results.every(r=>r.meta.changes===1)};
}
