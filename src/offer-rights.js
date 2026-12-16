import {recordId} from './operations.js';
import {findConflicts} from './ip-rights.js';
const admin=a=>{if(a?.role!=='admin'||typeof a.email!=='string')throw new TypeError('Admin required');};
export async function linkOfferRight(db,offerId,grantId,actor){
 admin(actor);if(!recordId(offerId)||!recordId(grantId))throw new TypeError('Invalid identifier');
 const r=await db.prepare("INSERT INTO commercial_offer_rights(offer_id,grant_id,actor) SELECT o.id,g.id,? FROM commercial_offers o JOIN ip_rights_grants g ON g.opportunity_id=o.opportunity_id WHERE o.id=? AND g.id=? AND o.stage='draft' AND g.status='draft' ON CONFLICT(offer_id,grant_id) DO NOTHING").bind(actor.email,offerId,grantId).run();
 return {saved:r.meta.changes===1};
}
export async function reviewOfferRights(db,offerId,actor){
 admin(actor);if(!recordId(offerId))throw new TypeError('Invalid identifier');
 const grants=(await db.prepare('SELECT g.* FROM commercial_offer_rights l JOIN ip_rights_grants g ON g.id=l.grant_id WHERE l.offer_id=?').bind(offerId).all()).results;
 const reviewed=[];
 for(const g of grants){const conflicts=(await findConflicts(db,g,actor)).filter(c=>c.id!==g.id);reviewed.push({grant:g,conflicts});}
 return {linked:grants.length,conflicts:reviewed.some(r=>r.conflicts.length>0),reviewed};
}
