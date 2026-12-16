import {recordId} from './operations.js';
function guard(actor,id){if(actor?.role!=='admin'||typeof actor.email!=='string'||!recordId(id))throw new TypeError('Invalid access');}
const earned="COALESCE((SELECT SUM(a.amount_minor) FROM crm_revenue_allocations a LEFT JOIN crm_contract_payment_reversals r ON r.payment_id=a.payment_id WHERE a.share_id=s.id AND a.currency=? AND r.payment_id IS NULL),0)";
const paid="COALESCE((SELECT SUM(t.amount_minor) FROM crm_revenue_settlements t LEFT JOIN crm_revenue_settlement_reversals r ON r.settlement_id=t.id WHERE t.share_id=s.id AND t.currency=? AND r.settlement_id IS NULL),0)";
export async function recordSettlement(db,d,actor){
 guard(actor,d.share_id);
 const n=Number(d.amount_minor),ref=String(d.reference??'').trim(),date=d.paid_on;
 if(!/^\d+$/.test(String(d.amount_minor))||!Number.isSafeInteger(n)||n<1||!ref||ref.length>2000||!/^[A-Z]{3}$/.test(d.currency)||typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date||date>new Date().toISOString().slice(0,10))throw new TypeError('Invalid settlement');
 const id=crypto.randomUUID();
 const r=await db.prepare("INSERT INTO crm_revenue_settlements(id,share_id,currency,amount_minor,paid_on,reference,actor) SELECT ?,s.id,?,?,?,?,? FROM crm_revenue_shares s WHERE s.id=? AND ?<="+earned+"-"+paid+" ON CONFLICT(share_id,currency,reference) DO NOTHING").bind(id,d.currency,n,date,ref,actor.email,d.share_id,n,d.currency,d.currency).run();
 return {id,saved:r.meta.changes===1};
}
export async function reverseSettlement(db,d,actor){
 guard(actor,d.settlement_id);
 const reason=String(d.reason??'').trim();if(!reason||reason.length>4000)throw new TypeError('Reason required');
 const r=await db.prepare("INSERT INTO crm_revenue_settlement_reversals(settlement_id,reason,actor) SELECT id,?,? FROM crm_revenue_settlements WHERE id=? ON CONFLICT(settlement_id) DO NOTHING").bind(reason,actor.email,d.settlement_id).run();
 return {saved:r.meta.changes===1};
}
export async function revenueBalances(db,id,actor){
 guard(actor,id);
 return (await db.prepare("WITH currencies AS (SELECT share_id,currency FROM crm_revenue_allocations UNION SELECT share_id,currency FROM crm_revenue_settlements), balances AS (SELECT s.id AS share_id,s.beneficiary,s.role,k.currency,COALESCE((SELECT SUM(a.amount_minor) FROM crm_revenue_allocations a LEFT JOIN crm_contract_payment_reversals r ON r.payment_id=a.payment_id WHERE a.share_id=s.id AND a.currency=k.currency AND r.payment_id IS NULL),0) AS earned,COALESCE((SELECT SUM(t.amount_minor) FROM crm_revenue_settlements t LEFT JOIN crm_revenue_settlement_reversals r ON r.settlement_id=t.id WHERE t.share_id=s.id AND t.currency=k.currency AND r.settlement_id IS NULL),0) AS paid FROM currencies k JOIN crm_revenue_shares s ON s.id=k.share_id JOIN crm_revenue_plans p ON p.id=s.plan_id WHERE p.contract_id=?) SELECT *,earned-paid AS balance FROM balances ORDER BY beneficiary,currency,share_id").bind(id).all()).results;
}
