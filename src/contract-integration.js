import {recordId} from './operations.js';
export async function createContractFromOffer(db,offerId,actor){
 if(actor?.role!=='admin'||typeof actor.email!=='string'||!recordId(offerId))throw new TypeError('Invalid access');
 const id=crypto.randomUUID();
 const insert=db.prepare("INSERT INTO crm_contracts(id,opportunity_id,title,stage,amount,currency,notes) SELECT ?,opportunity_id,title,'draft',CAST(amount_minor AS TEXT),currency,'Amount recorded in minor units; see offer snapshot' FROM commercial_offers WHERE id=? AND stage='accepted' AND NOT EXISTS(SELECT 1 FROM crm_contract_offer_sources WHERE offer_id=?)").bind(id,offerId,offerId);
 const source=db.prepare("INSERT INTO crm_contract_offer_sources(contract_id,offer_id,offer_revision,terms_snapshot,actor) SELECT ?,o.id,o.revision,json_object('title',o.title,'offer_type',o.offer_type,'amount_minor',o.amount_minor,'currency',o.currency,'territory',o.territory,'rights_scope',o.rights_scope,'exclusivity',o.exclusivity,'term_months',o.term_months,'royalty_bps',o.royalty_bps,'payment_terms',o.payment_terms,'valid_until',o.valid_until),? FROM commercial_offers o WHERE o.id=? AND o.stage='accepted' AND EXISTS(SELECT 1 FROM crm_contracts WHERE id=?)").bind(id,actor.email,offerId,id);
 const result=await db.batch([insert,source]);
 return {id,saved:result.every(r=>r.meta.changes===1)};
}
