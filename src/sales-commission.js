import {recordId} from './operations.js';
import {esc} from './media.js';
export async function addAgentCommission(db,d,a){
 if(a?.role!=='admin'||typeof a.email!=='string'||!recordId(d.plan_id)||!recordId(d.contract_id)||d.confirm!=='yes')throw new TypeError('Invalid commission');
 const r=await db.prepare("INSERT INTO crm_revenue_shares(id,plan_id,beneficiary,partner_id,role,share_bps,actor) SELECT ?,pl.id,p.title,p.id,'agent',r.commission_bps,? FROM crm_revenue_plans pl JOIN crm_contracts c ON c.id=pl.contract_id JOIN crm_sales_referrals r ON r.opportunity_id=c.opportunity_id JOIN crm_sales_agents s ON s.id=r.agent_id JOIN crm_partners p ON p.id=s.partner_id WHERE pl.id=? AND c.id=? AND pl.status='draft' AND r.status='approved' AND r.commission_bps>0 AND r.commission_bps+COALESCE((SELECT SUM(share_bps) FROM crm_revenue_shares WHERE plan_id=pl.id),0)<=10000 AND NOT EXISTS(SELECT 1 FROM crm_revenue_shares WHERE plan_id=pl.id AND role='agent' AND partner_id=p.id)").bind(crypto.randomUUID(),a.email,d.plan_id,d.contract_id).run();
 return {saved:r.meta.changes===1};
}
export async function commissionPanel(db,c,a){
 const r=await db.prepare("SELECT r.commission_bps,p.title FROM crm_sales_referrals r JOIN crm_sales_agents s ON s.id=r.agent_id JOIN crm_partners p ON p.id=s.partner_id WHERE r.opportunity_id=? AND r.status='approved'").bind(c.opportunity_id).first();
 if(!r)return '';
 const plans=(await db.prepare("SELECT id,version FROM crm_revenue_plans WHERE contract_id=? AND status='draft'").bind(c.id).all()).results;
 return '<article><h2>کمیسیون نماینده</h2><p>'+esc(r.title)+' · '+r.commission_bps/100+'٪</p><p>با تأیید شرایط قرارداد، سهم از دریافت ناخالص ثبت‌شده تخصیص می‌یابد؛ پرداخت خودکار نیست.</p>'+plans.map(p=>'<form method="post" action="/admin/sales/commission"><input type="hidden" name="csrf" value="'+esc(a.csrf)+'"><input type="hidden" name="contract_id" value="'+esc(c.id)+'"><input type="hidden" name="plan_id" value="'+esc(p.id)+'"><label><input type="checkbox" name="confirm" value="yes" required> مبنای کمیسیون با قرارداد مطابقت دارد.</label><button>افزودن سهم نماینده به برنامه '+p.version+'</button></form>').join('')+'</article>';
}
export async function salesMetrics(db,a){
 if(a?.role!=='admin')throw new TypeError('Invalid access');
 const rows=(await db.prepare("SELECT p.title,COUNT(r.id) AS referrals,SUM(CASE WHEN r.status='approved' THEN 1 ELSE 0 END) AS approved,SUM(CASE WHEN r.status='approved' AND o.stage='won' THEN 1 ELSE 0 END) AS won FROM crm_sales_agents s JOIN crm_partners p ON p.id=s.partner_id LEFT JOIN crm_sales_referrals r ON r.agent_id=s.id LEFT JOIN crm_opportunities o ON o.id=r.opportunity_id GROUP BY s.id,p.title ORDER BY won DESC,p.title LIMIT 500").all()).results;
 return '<article><h2>عملکرد نمایندگان</h2>'+rows.map(r=>'<p>'+esc(r.title)+' · معرفی '+r.referrals+' · تأیید '+r.approved+' · موفق '+r.won+'</p>').join('')+'<a href="/admin/revenue">گزارش درآمد و تسویه به تفکیک ارز</a></article>';
}
