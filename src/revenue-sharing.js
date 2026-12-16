import {recordId} from './operations.js';
function guard(actor,id){if(actor?.role!=='admin'||typeof actor.email!=='string'||!recordId(id))throw new TypeError('Invalid access');}
export async function createRevenuePlan(db,id,actor){
 guard(actor,id);const plan=crypto.randomUUID();
 const r=await db.prepare("INSERT INTO crm_revenue_plans(id,contract_id,version,actor) SELECT ?,c.id,COALESCE((SELECT MAX(version) FROM crm_revenue_plans WHERE contract_id=c.id),0)+1,? FROM crm_contracts c WHERE c.id=? AND c.stage IN ('draft','review','signed','in_execution')").bind(plan,actor.email,id).run();
 return {id:plan,saved:r.meta.changes===1};
}
export async function addRevenueShare(db,d,actor){
 guard(actor,d.plan_id);
 const name=String(d.beneficiary??'').trim(),bps=Number(d.share_bps),partner=d.partner_id||null;
 if(!name||name.length>500||!/^\d+$/.test(String(d.share_bps))||!Number.isInteger(bps)||bps<1||bps>10000||!['owner','dibamedia','partner','agent','other'].includes(d.role)||(partner&&!recordId(partner)))throw new TypeError('Invalid share');
 const id=crypto.randomUUID();
 const r=await db.prepare("INSERT INTO crm_revenue_shares(id,plan_id,beneficiary,partner_id,role,share_bps,actor) SELECT ?,p.id,?,?,?,?,? FROM crm_revenue_plans p WHERE p.id=? AND p.status='draft' AND ?+COALESCE((SELECT SUM(share_bps) FROM crm_revenue_shares WHERE plan_id=p.id),0)<=10000 AND (? IS NULL OR EXISTS(SELECT 1 FROM crm_partners WHERE id=?))").bind(id,name,partner,d.role,bps,actor.email,d.plan_id,bps,partner,partner).run();
 return {id,saved:r.meta.changes===1};
}
export async function activateRevenuePlan(db,id,actor){
 guard(actor,id);
 const r=await db.prepare("UPDATE crm_revenue_plans SET status='active' WHERE id=? AND status='draft' AND (SELECT SUM(share_bps) FROM crm_revenue_shares WHERE plan_id=?)=10000 AND NOT EXISTS(SELECT 1 FROM crm_revenue_plans p WHERE p.contract_id=crm_revenue_plans.contract_id AND p.status='active')").bind(id,id).run();
 return {saved:r.meta.changes===1};
}
export function splitMinor(amount,shares){
 if(!Number.isSafeInteger(amount)||amount<0||!shares.length||shares.some(s=>!Number.isInteger(s.share_bps)||s.share_bps<1)||shares.reduce((a,s)=>a+s.share_bps,0)!==10000)throw new TypeError('Invalid allocation');
 const n=BigInt(amount);
 const rows=shares.map(s=>({id:s.id,amount:n*BigInt(s.share_bps)/10000n,remainder:n*BigInt(s.share_bps)%10000n}));
 let left=n-rows.reduce((a,s)=>a+s.amount,0n);
 rows.sort((a,b)=>a.remainder===b.remainder?(a.id<b.id?-1:a.id>b.id?1:0):a.remainder>b.remainder?-1:1);
 for(const r of rows){if(left===0n)break;r.amount++;left--;}
 return rows.map(r=>({share_id:r.id,amount_minor:Number(r.amount)}));
}

export async function allocateRevenue(db,paymentId,actor){
 guard(actor,paymentId);
 const p=await db.prepare("SELECT p.amount_minor,i.currency,pl.id AS plan_id FROM crm_contract_payments p JOIN crm_contract_installments i ON i.id=p.installment_id JOIN crm_revenue_plans pl ON pl.contract_id=i.contract_id AND pl.status='active' WHERE p.id=? AND i.direction='receivable' AND NOT EXISTS(SELECT 1 FROM crm_contract_payment_reversals WHERE payment_id=p.id) AND NOT EXISTS(SELECT 1 FROM crm_revenue_allocations WHERE payment_id=p.id)").bind(paymentId).first();
 if(!p)return {saved:false};
 const shares=(await db.prepare('SELECT id,share_bps FROM crm_revenue_shares WHERE plan_id=? ORDER BY id').bind(p.plan_id).all()).results;
 const rows=splitMinor(p.amount_minor,shares);
 const payload=JSON.stringify(rows.map(r=>({...r,id:crypto.randomUUID()})));
 const result=await db.prepare("INSERT INTO crm_revenue_allocations(id,payment_id,share_id,currency,amount_minor,actor) SELECT json_extract(j.value,'$.id'),p.id,s.id,i.currency,json_extract(j.value,'$.amount_minor'),? FROM json_each(?) j JOIN crm_revenue_shares s ON s.id=json_extract(j.value,'$.share_id') JOIN crm_revenue_plans pl ON pl.id=s.plan_id JOIN crm_contract_payments p ON p.id=? JOIN crm_contract_installments i ON i.id=p.installment_id AND i.contract_id=pl.contract_id WHERE pl.id=? AND pl.status='active' AND i.direction='receivable' AND p.amount_minor=? AND NOT EXISTS(SELECT 1 FROM crm_contract_payment_reversals WHERE payment_id=p.id) AND NOT EXISTS(SELECT 1 FROM crm_revenue_allocations WHERE payment_id=p.id)").bind(actor.email,payload,paymentId,p.plan_id,p.amount_minor).run();
 return {saved:result.meta.changes===rows.length,count:result.meta.changes};
}
export async function listRevenueAllocations(db,id,actor){
 guard(actor,id);
 return (await db.prepare("SELECT a.*,s.beneficiary,s.role,s.share_bps,p.paid_on,p.reference,r.reason AS reversal_reason FROM crm_revenue_allocations a JOIN crm_revenue_shares s ON s.id=a.share_id JOIN crm_revenue_plans pl ON pl.id=s.plan_id JOIN crm_contract_payments p ON p.id=a.payment_id LEFT JOIN crm_contract_payment_reversals r ON r.payment_id=p.id WHERE pl.contract_id=? ORDER BY p.paid_on DESC,a.id LIMIT 500").bind(id).all()).results;
}
