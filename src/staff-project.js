import {notArchived} from './staff-operational.js';
// RC3.21 project journal. Explicitly curated non-confidential milestones;
// never imports production records or reads customer details.
export const projectSchema=[
 "CREATE TABLE IF NOT EXISTS staging_project_updates (id TEXT PRIMARY KEY, title TEXT NOT NULL, summary TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('strategy','product','operations','verification','next')), status TEXT NOT NULL CHECK(status IN ('done','in_progress','planned')), evidence TEXT NOT NULL DEFAULT '', event_date TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
 "CREATE INDEX IF NOT EXISTS staging_project_updates_date ON staging_project_updates(event_date DESC,created_at DESC)"
];
const labels={strategy:'راهبرد و اسناد',product:'محصول و سایت',operations:'عملیات',verification:'آزمون و کیفیت',next:'گام بعدی'};
const statuses={done:'انجام‌شده',in_progress:'در حال انجام',planned:'برنامه‌ریزی‌شده'};
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clean=(v,n)=>typeof v==='string'&&v.trim().length>0&&v.trim().length<=n?v.trim():null;
const validDate=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const live="EXISTS (SELECT 1 FROM admin_staff_sessions s JOIN admin_staff a ON a.id=s.staff_id WHERE s.token_digest=? AND s.staff_id=? AND s.revoked_at IS NULL AND datetime(s.expires_at)>CURRENT_TIMESTAMP AND a.status='active' AND a.role=?)";
const args=u=>[u.sessionDigest,u.id,u.role];
export const maySeeProject=u=>!!u&&['commercial_manager','commercial_operator','content_manager','finance_officer'].includes(u.role);
function renderRows(rows){
 return rows.length?rows.map(r=>'<article class="journal"><h3>'+esc(r.title)+'</h3><small>'+esc(r.event_date)+' · '+esc(labels[r.kind])+' · '+esc(statuses[r.status])+'</small><p>'+esc(r.summary)+'</p>'+(r.evidence?'<small>مرجع: '+esc(r.evidence)+'</small>':'')+'</article>').join(''):'<p>هنوز گزارشی ثبت نشده است.</p>';
}
export async function staffProjectView(db,u,limit=6){
 if(!maySeeProject(u))return '';
 const r=await db.prepare("SELECT title,summary,kind,status,evidence,event_date FROM staging_project_updates WHERE "+live+" ORDER BY event_date DESC,created_at DESC LIMIT ?").bind(...args(u),limit).all();
 return '<section><h2>آخرین اقدامات واقعی پروژه</h2><p>گزارش‌های تأییدشده یا برنامه‌های مشخص؛ جدا از داده آزمایشی.</p>'+renderRows(r.results)+'</section>';
}
export async function ownerProjectView(db,admin){
 if(admin?.role!=='admin'||admin.email!=='dibamedia-admin')throw new Error('Forbidden');
 const r=await db.prepare("SELECT title,summary,kind,status,evidence,event_date FROM staging_project_updates ORDER BY event_date DESC,created_at DESC LIMIT 100").all();
 const a=await db.prepare("SELECT status,COUNT(*) n FROM admin_staff WHERE "+notArchived('admin_staff.id')+" GROUP BY status").all();
 const w=await db.prepare("SELECT stage,COUNT(*) n FROM staff_work_items WHERE "+notArchived('staff_work_items.created_by')+" GROUP BY stage").all();
 const rec=await db.prepare("SELECT kind,state,COUNT(*) n FROM staging_records WHERE "+notArchived('staging_records.owner_id')+" GROUP BY kind,state").all();
 const crm=await db.prepare("SELECT stage,COUNT(*) n FROM staging_crm_opportunities WHERE "+notArchived('staging_crm_opportunities.owner_id')+" GROUP BY stage").all();
 const customers=await db.prepare("SELECT COUNT(*) n FROM staging_crm_customers WHERE "+notArchived('staging_crm_customers.owner_id')).first();
 const fin=await db.prepare("SELECT c.currency,CAST(SUM(c.amount) AS TEXT) amount,CAST(SUM(COALESCE(p.paid,0)) AS TEXT) collected FROM staging_finance_cases c LEFT JOIN (SELECT i.case_id,SUM(p.amount) paid FROM staging_finance_installments i JOIN staging_finance_payments p ON p.installment_id=i.id GROUP BY i.case_id) p ON p.case_id=c.id WHERE "+notArchived('c.owner_id')+" GROUP BY c.currency").all();
 const fm=x=>BigInt(x).toLocaleString('fa-IR');
 const business='<article><h2>فعالیت تجاری و مالی محیط مستقل</h2><p>مشتریان: '+esc(customers.n)+'</p><ul>'+crm.results.map(x=>'<li>'+esc(x.stage)+' · '+esc(x.n)+'</li>').join('')+'</ul>'+fin.results.map(x=>'<p>'+esc(x.currency)+' · قرارداد: '+esc(fm(x.amount))+' · وصول: '+esc(fm(x.collected))+' · مانده: '+esc(fm(BigInt(x.amount)-BigInt(x.collected)))+'</p>').join('')+'<p>فقط پرونده‌های عملیاتی؛ سوابق آزمون پیش از راه‌اندازی جدا شده‌اند.</p></article>';
 const hidden='<input type="hidden" name="csrf" value="'+esc(admin.csrf)+'">';
 const form='<article><h2>ثبت گزارش پیشرفت جدید</h2><p>فقط گزارش غیرمحرمانه؛ آمار واقعی را از برنامه و داده آزمایشی متمایز کنید.</p><form method="post" action="/staff/manage/project">'+hidden+'<label>عنوان<input name="title" maxlength="120" required></label><label>خلاصه<textarea name="summary" maxlength="1000" required></textarea></label><label>حوزه<select name="kind">'+Object.entries(labels).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+'</select></label><label>وضعیت<select name="status">'+Object.entries(statuses).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+'</select></label><label>تاریخ<input type="date" name="event_date" required></label><label>مرجع (اختیاری؛ بدون اطلاعات محرمانه)<input name="evidence" maxlength="160"></label><button>ثبت گزارش</button></form></article>';
 const counts=(rows,key)=>rows.map(x=>'<li>'+esc(x[key])+' · '+esc(x.n)+'</li>').join('');
 return '<p><a href="/staff/manage">مدیریت حساب‌ها</a></p><h1>داشبورد راهبری دیبامدیا</h1><p>عملکرد ثبت‌شده سامانه و گزارش واقعی پروژه. آمار کارتابل و پرونده‌های عملیاتی سامانه داخلی.</p><div class="cards"><article><h2>حساب‌های عملیاتی</h2><ul>'+counts(a.results,'status')+'</ul></article><article><h2>کارتابل</h2><ul>'+counts(w.results,'stage')+'</ul></article><article><h2>پرونده‌ها</h2><ul>'+rec.results.map(x=>'<li>'+esc(x.kind)+' / '+esc(x.state)+' · '+esc(x.n)+'</li>').join('')+'</ul></article></div>'+business+form+'<h2>تاریخچه اقدامات</h2>'+renderRows(r.results);
}
export async function addProjectUpdate(db,admin,d){
 if(admin?.role!=='admin'||admin.email!=='dibamedia-admin')return false;
 const t=clean(d.title,120),s=clean(d.summary,1000),e=typeof d.evidence==='string'&&d.evidence.trim().length<=160?d.evidence.trim():null;
 if(!t||!s||e===null||!Object.hasOwn(labels,d.kind)||!Object.hasOwn(statuses,d.status)||!validDate(d.event_date))return false;
 const r=await db.prepare("INSERT INTO staging_project_updates(id,title,summary,kind,status,evidence,event_date) VALUES (?,?,?,?,?,?,?)").bind(crypto.randomUUID(),t,s,d.kind,d.status,e,d.event_date).run();
 return r.meta.changes===1;
}
