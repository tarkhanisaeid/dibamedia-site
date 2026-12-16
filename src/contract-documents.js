import {recordId} from './operations.js';
export const documentKinds=['draft','signed','nda','ownership','annex','other'];
export async function addContractDocument(db,data,actor){
 if(actor?.role!=='admin'||typeof actor.email!=='string'||!recordId(data.contract_id))throw new TypeError('Invalid access');
 const clean=(v,max,required=false)=>{if(typeof v!=='string'||v.length>max||(required&&!v.trim()))throw new TypeError('Invalid document');return v.trim()};
 if(!documentKinds.includes(data.kind))throw new TypeError('Invalid kind');
 const title=clean(data.title,180,true),reference=clean(data.reference,2000,true),version=clean(data.version_label,80);
 const id=crypto.randomUUID();
 const r=await db.prepare("INSERT INTO crm_contract_documents(id,contract_id,kind,title,reference,version_label,actor) SELECT ?,id,?,?,?,?,? FROM crm_contracts WHERE id=? AND stage NOT IN ('cancelled','completed')").bind(id,data.kind,title,reference,version,actor.email,data.contract_id).run();
 return {id,saved:r.meta.changes===1};
}
export async function listContractDocuments(db,id,actor){
 if(actor?.role!=='admin'||!recordId(id))throw new TypeError('Invalid access');
 return (await db.prepare('SELECT * FROM crm_contract_documents WHERE contract_id=? ORDER BY created_at DESC,id DESC LIMIT 100').bind(id).all()).results;
}
