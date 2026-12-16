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

export const offerTransitions=Object.freeze({draft:['review','withdrawn'],review:['draft','approved','withdrawn'],approved:['draft','sent','withdrawn'],sent:['accepted','rejected','expired','withdrawn'],accepted:[],rejected:[],expired:[],withdrawn:[]});
export async function transitionOffer(db,data,actor){
 if(actor?.role!=='admin'||typeof actor.email!=='string')throw new TypeError('Admin required');
 const {id,from_stage,to_stage}=data;
 const revision=Number(data.revision);
 const note=typeof data.note==='string'?data.note.trim():'';
 if(!recordId(id)||!Object.hasOwn(offerTransitions,from_stage)||!offerTransitions[from_stage].includes(to_stage)||!/^\d+$/.test(String(data.revision))||!Number.isSafeInteger(revision)||revision<0||revision>=Number.MAX_SAFE_INTEGER||note.length>2000)throw new TypeError('Invalid transition');
 // D1 batch is atomic. The event is inserted only for the expected current state.
 const eventId=crypto.randomUUID();
 const insert=db.prepare("INSERT INTO commercial_offer_events(id,offer_id,revision,from_stage,to_stage,actor,note) SELECT ?,id,revision+1,stage,?,?,? FROM commercial_offers WHERE id=? AND stage=? AND revision=? AND (? NOT IN ('approved','sent','accepted') OR valid_until IS NULL OR valid_until>=date('now')) AND (? NOT IN ('approved','sent','accepted') OR ((offer_type NOT IN ('sale','license','distribution') OR EXISTS(SELECT 1 FROM commercial_offer_rights l WHERE l.offer_id=commercial_offers.id)) AND NOT EXISTS(SELECT 1 FROM commercial_offer_rights l JOIN ip_rights_grants g ON g.id=l.grant_id WHERE l.offer_id=commercial_offers.id AND (g.status NOT IN ('draft','active') OR EXISTS(SELECT 1 FROM ip_rights_grants x WHERE x.id<>g.id AND x.ip_id=g.ip_id AND x.right_type=g.right_type AND x.status='active' AND (x.territory=g.territory OR x.territory='WORLD' OR g.territory='WORLD') AND x.starts_on<=g.ends_on AND x.ends_on>=g.starts_on AND (x.exclusivity='exclusive' OR g.exclusivity='exclusive'))))))").bind(eventId,to_stage,actor.email,note,id,from_stage,revision,to_stage,to_stage);
 const update=db.prepare("UPDATE commercial_offers SET stage=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND stage=? AND revision=? AND EXISTS(SELECT 1 FROM commercial_offer_events WHERE id=? AND offer_id=commercial_offers.id)").bind(to_stage,id,from_stage,revision,eventId);
 const results=await db.batch([insert,update]);
 return {saved:results[0].meta.changes===1&&results[1].meta.changes===1};
}
