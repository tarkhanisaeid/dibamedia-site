import {recordId} from './operations.js';
export const contractTransitions={draft:['review','cancelled'],review:['draft','signed','cancelled'],signed:['in_execution','cancelled'],in_execution:['completed','cancelled'],completed:[],cancelled:[]};
export async function transitionContract(db,d,actor){
 if(actor?.role!=='admin'||typeof actor.email!=='string'||!recordId(d.contract_id))throw new TypeError('Invalid access');
 const rev=Number(d.revision);
 if(!/^\d+$/.test(String(d.revision))||!Number.isSafeInteger(rev)||rev>=Number.MAX_SAFE_INTEGER||!Object.hasOwn(contractTransitions,d.from_stage)||!contractTransitions[d.from_stage].includes(d.to_stage)||typeof d.note!=='string'||d.note.length>4000)throw new TypeError('Invalid transition');
 if(d.to_stage==='cancelled'&&!d.note.trim())throw new TypeError('Cancellation reason required');
 const event=crypto.randomUUID();
 const insert=db.prepare("INSERT INTO crm_contract_events(id,contract_id,revision,from_stage,to_stage,actor,note) SELECT ?,c.id,c.revision+1,c.stage,?,?,? FROM crm_contracts c WHERE c.id=? AND c.revision=? AND c.stage=? AND (? NOT IN ('review','signed') OR EXISTS(SELECT 1 FROM crm_contract_legal l WHERE l.contract_id=c.id AND trim(l.party_a)<>'' AND trim(l.party_b)<>'' AND trim(l.governing_law)<>'' AND (trim(l.terms_fa)<>'' OR trim(l.terms_en)<>''))) AND (?<>'signed' OR EXISTS(SELECT 1 FROM crm_contract_documents d WHERE d.contract_id=c.id AND d.kind='signed')) AND (?<>'completed' OR NOT EXISTS(SELECT 1 FROM crm_contract_obligations o WHERE o.contract_id=c.id AND o.status IN ('pending','in_progress')))").bind(event,d.to_stage,actor.email,d.note.trim(),d.contract_id,rev,d.from_stage,d.to_stage,d.to_stage,d.to_stage);
 const update=db.prepare("UPDATE crm_contracts SET stage=?,signed_on=CASE WHEN (SELECT to_stage FROM crm_contract_events WHERE id=?)='signed' AND signed_on='' THEN date('now') ELSE signed_on END,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND revision=? AND EXISTS(SELECT 1 FROM crm_contract_events WHERE id=? AND contract_id=crm_contracts.id)").bind(d.to_stage,event,d.contract_id,rev,event);
 const result=await db.batch([insert,update]);return {saved:result.every(r=>r.meta.changes===1)};
}
