import {recordId} from './operations.js';
export async function saveContractLegal(db,data,actor){
 if(actor?.role!=='admin'||typeof actor.email!=='string'||!recordId(data.contract_id))throw new TypeError('Invalid access');
 const clean=(v,max)=>{if(typeof v!=='string'||v.length>max)throw new TypeError('Invalid text');return v.trim()};
 const values=[clean(data.party_a,500),clean(data.party_b,500),clean(data.governing_law,500),clean(data.terms_fa,30000),clean(data.terms_en,30000)];
 const revision=Number(data.revision);
 if(!/^-?\d+$/.test(String(data.revision))||!Number.isSafeInteger(revision)||revision< -1||revision>=Number.MAX_SAFE_INTEGER)throw new TypeError('Invalid revision');
 const q=revision===-1?db.prepare("INSERT INTO crm_contract_legal(contract_id,party_a,party_b,governing_law,terms_fa,terms_en,actor) SELECT id,?,?,?,?,?,? FROM crm_contracts WHERE id=? AND stage='draft' ON CONFLICT(contract_id) DO NOTHING").bind(...values,actor.email,data.contract_id):db.prepare("UPDATE crm_contract_legal SET party_a=?,party_b=?,governing_law=?,terms_fa=?,terms_en=?,actor=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE contract_id=? AND revision=? AND EXISTS(SELECT 1 FROM crm_contracts c WHERE c.id=crm_contract_legal.contract_id AND c.stage='draft')").bind(...values,actor.email,data.contract_id,revision);
 const r=await q.run();return {saved:r.meta.changes===1};
}
