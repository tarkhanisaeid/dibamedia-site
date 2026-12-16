import {recordId} from './operations.js';
function guard(actor,id){if(actor?.role!=='admin'||typeof actor.email!=='string'||!recordId(id))throw new TypeError('Invalid access');}
function clean(v,max){const s=String(v??'').trim();if(s.length>max)throw new TypeError('Field too long');return s;}
function amount(v){if(!/^\d+$/.test(String(v))||!Number.isSafeInteger(Number(v))||Number(v)<1)throw new TypeError('Invalid amount');return Number(v);}
function date(v){if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v)throw new TypeError('Invalid date');return v;}
export async function createInstallment(db,d,actor){
 guard(actor,d.contract_id);
 const title=clean(d.title,180),notes=clean(d.notes,6000),due=date(d.due_on),n=amount(d.amount_minor);
 if(!title||!['receivable','payable'].includes(d.direction)||!/^[A-Z]{3}$/.test(d.currency))throw new TypeError('Invalid installment');
 const id=crypto.randomUUID();
 const r=await db.prepare("INSERT INTO crm_contract_installments(id,contract_id,title,direction,currency,amount_minor,due_on,notes,actor) SELECT ?,id,?,?,?,?,?,?,? FROM crm_contracts WHERE id=? AND stage IN ('draft','review','signed','in_execution')").bind(id,title,d.direction,d.currency,n,due,notes,actor.email,d.contract_id).run();
 return {id,saved:r.meta.changes===1};
}
export async function recordPayment(db,d,actor){
 guard(actor,d.installment_id);
 const n=amount(d.amount_minor),paid=date(d.paid_on),ref=clean(d.reference,2000);
 if(!ref||!['bank','cash','other'].includes(d.method)||paid>new Date().toISOString().slice(0,10))throw new TypeError('Invalid payment');
 const id=crypto.randomUUID();
 const r=await db.prepare("INSERT INTO crm_contract_payments(id,installment_id,amount_minor,paid_on,method,reference,actor) SELECT ?,i.id,?,?,?,?,? FROM crm_contract_installments i JOIN crm_contracts c ON c.id=i.contract_id WHERE i.id=? AND c.stage IN ('signed','in_execution','completed') AND ?<=i.amount_minor-COALESCE((SELECT SUM(p.amount_minor) FROM crm_contract_payments p LEFT JOIN crm_contract_payment_reversals r ON r.payment_id=p.id WHERE p.installment_id=i.id AND r.payment_id IS NULL),0) ON CONFLICT(installment_id,reference) DO NOTHING").bind(id,n,paid,d.method,ref,actor.email,d.installment_id,n).run();
 return {id,saved:r.meta.changes===1};
}
export async function reversePayment(db,d,actor){
 guard(actor,d.payment_id);
 const reason=clean(d.reason,4000);if(!reason)throw new TypeError('Reason required');
 const r=await db.prepare("INSERT INTO crm_contract_payment_reversals(payment_id,reason,actor) SELECT id,?,? FROM crm_contract_payments WHERE id=? ON CONFLICT(payment_id) DO NOTHING").bind(reason,actor.email,d.payment_id).run();
 return {saved:r.meta.changes===1};
}
export async function listInstallments(db,id,actor){
 guard(actor,id);
 return (await db.prepare("WITH balances AS (SELECT i.*,COALESCE((SELECT SUM(p.amount_minor) FROM crm_contract_payments p LEFT JOIN crm_contract_payment_reversals r ON r.payment_id=p.id WHERE p.installment_id=i.id AND r.payment_id IS NULL),0) AS paid_minor FROM crm_contract_installments i WHERE i.contract_id=?) SELECT *,amount_minor-paid_minor AS remaining_minor,CASE WHEN paid_minor=amount_minor THEN 'paid' WHEN due_on<date('now') THEN 'overdue' WHEN paid_minor>0 THEN 'partial' ELSE 'pending' END AS status FROM balances ORDER BY due_on,id LIMIT 200").bind(id).all()).results;
}
