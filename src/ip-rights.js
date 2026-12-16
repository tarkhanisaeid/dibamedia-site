import {recordId} from './operations.js';
export const rightTypes=['broadcast','digital','adaptation','publishing','merchandise','advertising','localization','events','other'];
const admin=a=>{if(a?.role!=='admin'||typeof a.email!=='string'||!a.email.trim())throw new TypeError('Admin required');};
const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
export function validateGrant(d){
 if(!recordId(d.ip_id)||(d.opportunity_id&&!recordId(d.opportunity_id))||!rightTypes.includes(d.right_type)||!(/^(?:[A-Z]{2}|WORLD)$/.test(d.territory||''))||!['exclusive','nonexclusive'].includes(d.exclusivity)||!date(d.starts_on)||!date(d.ends_on)||d.ends_on<d.starts_on||typeof d.licensee!=='string'||!d.licensee.trim()||d.licensee.length>200||typeof (d.notes??'')!=='string'||(d.notes??'').length>4000)throw new TypeError('Invalid grant');
 return {...d,licensee:d.licensee.trim(),notes:d.notes??'',opportunity_id:d.opportunity_id||null};
}
const conflict="g.ip_id=? AND g.right_type=? AND g.status='active' AND (g.territory=? OR g.territory='WORLD' OR ?='WORLD') AND g.starts_on<=? AND g.ends_on>=? AND (g.exclusivity='exclusive' OR ?='exclusive')";
const scope=d=>[d.ip_id,d.right_type,d.territory,d.territory,d.ends_on,d.starts_on,d.exclusivity];
export async function findConflicts(db,data,actor){
 admin(actor);const d=validateGrant(data);
 return (await db.prepare('SELECT g.id,g.territory,g.exclusivity,g.starts_on,g.ends_on,g.licensee FROM ip_rights_grants g WHERE '+conflict+' ORDER BY g.starts_on LIMIT 100').bind(...scope(d)).all()).results;
}
export async function createGrant(db,data,actor){
 admin(actor);const d=validateGrant(data),id=crypto.randomUUID();
 const r=await db.prepare("INSERT INTO ip_rights_grants(id,ip_id,opportunity_id,right_type,territory,exclusivity,licensee,starts_on,ends_on,notes,actor) SELECT ?,id,?,?,?,?,?,?,?,?,? FROM ip_catalog WHERE id=? AND (? IS NULL OR EXISTS(SELECT 1 FROM crm_opportunities WHERE id=?))").bind(id,d.opportunity_id,d.right_type,d.territory,d.exclusivity,d.licensee,d.starts_on,d.ends_on,d.notes,actor.email,d.ip_id,d.opportunity_id,d.opportunity_id).run();
 return {id,saved:r.meta.changes===1};
}
export async function activateGrant(db,id,revision,actor){
 admin(actor);if(!recordId(id)||!Number.isSafeInteger(revision)||revision<0)throw new TypeError('Invalid grant revision');
 const r=await db.prepare("UPDATE ip_rights_grants AS t SET status='active',revision=revision+1,actor=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND revision=? AND status='draft' AND NOT EXISTS(SELECT 1 FROM commercial_offer_rights r WHERE r.grant_id=t.id) AND NOT EXISTS(SELECT 1 FROM ip_rights_grants g WHERE g.ip_id=t.ip_id AND g.right_type=t.right_type AND g.status='active' AND (g.territory=t.territory OR g.territory='WORLD' OR t.territory='WORLD') AND g.starts_on<=t.ends_on AND g.ends_on>=t.starts_on AND (g.exclusivity='exclusive' OR t.exclusivity='exclusive'))").bind(actor.email,id,revision).run();
 return {saved:r.meta.changes===1};
}
