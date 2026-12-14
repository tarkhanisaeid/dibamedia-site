import {recordId} from './operations.js';
export const offerTypes=['sale','license','distribution','coproduction','investment','service','other'];
export const exclusivityTypes=['unspecified','exclusive','nonexclusive'];
export function validateOffer(data){
 const clean=(v,max,required=false)=>{if(typeof v!=='string'||v.trim().length>max||(required&&!v.trim()))throw new TypeError('Invalid text');return v.trim()};
 const integer=(v,min,max,optional=false)=>{if(optional&&(v===''||v==null))return null;if(!/^\d+$/.test(String(v)))throw new TypeError('Invalid integer');const n=Number(v);if(!Number.isSafeInteger(n)||n<min||n>max)throw new TypeError('Invalid range');return n};
 if(!recordId(data.opportunity_id)||!offerTypes.includes(data.offer_type)||!exclusivityTypes.includes(data.exclusivity)||!/^[A-Z]{3}$/.test(data.currency))throw new TypeError('Invalid offer');
 const date=data.valid_until||null;
 if(date&&(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date))throw new TypeError('Invalid date');
 return {opportunity_id:data.opportunity_id,title:clean(data.title,180,true),offer_type:data.offer_type,currency:data.currency,amount_minor:integer(data.amount_minor,0,Number.MAX_SAFE_INTEGER),territory:clean(data.territory||'',500),rights_scope:clean(data.rights_scope||'',4000),exclusivity:data.exclusivity,term_months:integer(data.term_months,1,1200,true),royalty_bps:integer(data.royalty_bps,0,10000,true),payment_terms:clean(data.payment_terms||'',4000),valid_until:date};
}
export async function createOffer(db,data,actor){
 if(actor?.role!=='admin'||typeof actor.email!=='string')throw new TypeError('Admin required');
 const v=validateOffer(data),id=crypto.randomUUID();
 const result=await db.prepare("INSERT INTO commercial_offers(id,opportunity_id,title,offer_type,currency,amount_minor,territory,rights_scope,exclusivity,term_months,royalty_bps,payment_terms,valid_until,actor) SELECT ?,id,?,?,?,?,?,?,?,?,?,?,?,? FROM crm_opportunities WHERE id=?").bind(id,v.title,v.offer_type,v.currency,v.amount_minor,v.territory,v.rights_scope,v.exclusivity,v.term_months,v.royalty_bps,v.payment_terms,v.valid_until,actor.email,v.opportunity_id).run();
 return {id,saved:result.meta.changes===1};
}
export async function listOffers(db,id,actor){
 if(actor?.role!=='admin'||!recordId(id))throw new TypeError('Invalid access');
 return (await db.prepare('SELECT * FROM commercial_offers WHERE opportunity_id=? ORDER BY created_at DESC,id DESC LIMIT 100').bind(id).all()).results;
}
