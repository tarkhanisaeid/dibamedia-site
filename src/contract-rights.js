import {recordId} from './operations.js';
export async function activateContractRights(db,id,actor){
 if(actor?.role!=='admin'||typeof actor.email!=='string'||!recordId(id))throw new TypeError('Invalid access');
 const sql=`WITH linked AS (
 SELECT g.* FROM crm_contracts c JOIN crm_contract_offer_sources s ON s.contract_id=c.id JOIN commercial_offer_rights r ON r.offer_id=s.offer_id JOIN ip_rights_grants g ON g.id=r.grant_id WHERE c.id=? AND c.stage IN ('signed','in_execution')
 ), blocked AS (
 SELECT 1 FROM linked WHERE status NOT IN ('draft','active')
 UNION ALL
 SELECT 1 FROM linked a JOIN ip_rights_grants b ON a.id<>b.id AND a.ip_id=b.ip_id AND a.right_type=b.right_type AND (a.territory=b.territory OR a.territory='WORLD' OR b.territory='WORLD') AND a.starts_on<=b.ends_on AND a.ends_on>=b.starts_on AND (a.exclusivity='exclusive' OR b.exclusivity='exclusive') WHERE b.status='active' OR b.id IN (SELECT id FROM linked)
 )
 UPDATE ip_rights_grants SET status='active',revision=revision+1,actor=?,updated_at=CURRENT_TIMESTAMP WHERE id IN (SELECT id FROM linked) AND status='draft' AND NOT EXISTS(SELECT 1 FROM blocked)`;
 const r=await db.prepare(sql).bind(id,actor.email).run();
 return {activated:r.meta.changes};
}
