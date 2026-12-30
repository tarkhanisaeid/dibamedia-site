import {notArchived} from './staff-operational.js';
// RC3.20: isolated staging records. No production tables or bindings are used.
import {validWorkId} from './staff-work.js';
export const recordsSchema=[
 "CREATE TABLE IF NOT EXISTS staging_records (id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('members','contracts','catalog','content')), owner_id TEXT NOT NULL REFERENCES admin_staff(id), title TEXT NOT NULL, description TEXT NOT NULL, state TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>=1), updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
 "CREATE INDEX IF NOT EXISTS staging_records_scope ON staging_records(kind,owner_id,state,updated_at)",
 "CREATE TABLE IF NOT EXISTS staging_record_events (id TEXT PRIMARY KEY, record_id TEXT NOT NULL REFERENCES staging_records(id), actor_id TEXT NOT NULL REFERENCES admin_staff(id), from_state TEXT, to_state TEXT NOT NULL, revision INTEGER NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(record_id,revision))"
];
const specs=Object.freeze({
 members:{title:'اعضا و درخواست عضویت',role:'commercial_manager',states:['new','review','accepted','declined']},
 contracts:{title:'قراردادها و تعهدات',role:'commercial_manager',states:['draft','review','ready','closed']},
 catalog:{title:'محصولات و IP',role:'content_manager',states:['draft','published','withdrawn'],published:true},
 content:{title:'محتوا و اخبار',role:'content_manager',states:['draft','published','withdrawn'],published:true}
});
const labels={new:'جدید',review:'در حال بررسی',accepted:'پذیرفته‌شده',declined:'ردشده',draft:'پیش‌نویس',ready:'آماده بررسی توافق',closed:'بسته‌شده',published:'منتشرشده در سامانه داخلی',withdrawn:'لغو انتشار'};
const getSpec=k=>Object.hasOwn(specs,k)?specs[k]:null;
const valid=u=>u&&validWorkId(u.id)&&/^[a-f0-9]{64}$/.test(u.sessionDigest||'');
const live="EXISTS (SELECT 1 FROM admin_staff_sessions s JOIN admin_staff a ON a.id=s.staff_id WHERE s.token_digest=? AND s.staff_id=? AND s.revoked_at IS NULL AND datetime(s.expires_at)>CURRENT_TIMESTAMP AND a.status='active' AND a.role=?)";
const args=u=>[u.sessionDigest,u.id,u.role];
export const canWriteRecords=(u,k)=>valid(u)&&getSpec(k)?.role===u.role;
export const canReadRecords=(u,k)=>canWriteRecords(u,k)||!!(valid(u)&&getSpec(k)?.published&&['viewer','commercial_manager','commercial_operator'].includes(u.role));
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clean=(x,n)=>typeof x==='string'&&x.trim()&&x.trim().length<=n?x.trim():null;
const hidden=(n,v)=>'<input type="hidden" name="'+esc(n)+'" value="'+esc(v)+'">';
export function recordsLinks(u){return Object.keys(specs).filter(k=>canReadRecords(u,k)).map(k=>'<a href="/staff/records/'+k+'">'+specs[k].title+'</a>').join(' · ')}
export async function recordsView(db,u,k){
 if(!canReadRecords(u,k))return null;
 const spec=getSpec(k),write=canWriteRecords(u,k);
 const rows=(await db.prepare("SELECT id,title,description,state,revision FROM staging_records WHERE kind=? AND "+live+(write?" AND owner_id=?":" AND state='published' AND "+notArchived('staging_records.owner_id'))+" ORDER BY updated_at DESC,id LIMIT 100").bind(k,...args(u),...(write?[u.id]:[])).all()).results;
 const base='/staff/records/'+k,csrf=hidden('csrf',u.csrf);
 const create=write?'<article><h2>ثبت پرونده</h2><form method="post" action="'+base+'/create">'+csrf+'<label>عنوان<input name="title" maxlength="120" required></label><label>شرح پرونده<textarea name="description" maxlength="1000" required></textarea></label><button>ثبت</button></form></article>':'';
 return '<p><a href="/staff">بازگشت به داشبورد</a></p><h1>'+esc(spec.title)+'</h1>'+(k==='content'&&write?'<p><a href="/staff/media">کتابخانه رسانه</a></p>':'')+'<p>اطلاعات ثبت‌شده در سامانه داخلی ذخیره می‌شود. انتشار داخلی، سایت عمومی را تغییر نمی‌دهد.</p>'+create+rows.map(r=>'<article><h2>'+(write?'<a href="'+base+'/'+esc(r.id)+'">'+esc(r.title)+'</a>':esc(r.title))+'</h2>'+(k==='content'&&!write?'<p><a href="'+base+'/'+esc(r.id)+'/preview">مطالعه محتوا</a></p>':'')+'<p class="work-summary">'+esc(r.description)+'</p><p>'+esc(labels[r.state])+'</p>'+(write?'<form method="post" action="'+base+'/'+esc(r.id)+'/state">'+csrf+hidden('revision',r.revision)+'<label>وضعیت<select name="state">'+spec.states.filter(x=>x!==r.state).map(x=>'<option value="'+x+'">'+esc(labels[x])+'</option>').join('')+'</select></label><button>تغییر وضعیت</button></form>':'')+'</article>').join('')+(rows.length?'':'<p>هنوز پرونده‌ای ثبت نشده است.</p>');
}
export async function createRecord(db,u,k,input){
 if(!canWriteRecords(u,k))return false;
 const title=clean(input.title,120),description=clean(input.description,1000);
 if(!title||!description)return false;
 const id=crypto.randomUUID(),event=crypto.randomUUID(),state=getSpec(k).states[0];
 const r=await db.batch([
 db.prepare("INSERT INTO staging_records(id,kind,owner_id,title,description,state) SELECT ?,?,?,?,?,? WHERE "+live).bind(id,k,u.id,title,description,state,...args(u)),
 db.prepare("INSERT INTO staging_record_events(id,record_id,actor_id,to_state,revision) SELECT ?,id,?,state,revision FROM staging_records WHERE id=?").bind(event,u.id,id)]);
 return r[0]?.meta?.changes===1;
}
export async function transitionRecord(db,u,k,id,input){
 if(!canWriteRecords(u,k)||!validWorkId(id)||!getSpec(k).states.includes(input.state)||!/^\d+$/.test(input.revision)||!Number.isSafeInteger(+input.revision)||+input.revision<1)return false;
 const rev=+input.revision,event=crypto.randomUUID();
 const r=await db.batch([
 db.prepare("INSERT INTO staging_record_events(id,record_id,actor_id,from_state,to_state,revision) SELECT ?,id,?,state,?,revision+1 FROM staging_records WHERE id=? AND kind=? AND owner_id=? AND revision=? AND state<>? AND "+live).bind(event,u.id,input.state,id,k,u.id,rev,input.state,...args(u)),
 db.prepare("UPDATE staging_records SET state=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND revision=? AND EXISTS (SELECT 1 FROM staging_record_events WHERE id=? AND record_id=?)").bind(input.state,id,rev,event,id)]);
 return r[1]?.meta?.changes===1;
}

export async function recordDashboard(db,u){
 const keys=Object.keys(specs).filter(k=>canReadRecords(u,k));
 if(!keys.length)return '';
 const out=[];
 for(const k of keys){
  const write=canWriteRecords(u,k);
  const rows=(await db.prepare("SELECT state,COUNT(*) n FROM staging_records WHERE kind=? AND "+live+(write?" AND owner_id=?":" AND state='published' AND "+notArchived('staging_records.owner_id'))+" GROUP BY state").bind(k,...args(u),...(write?[u.id]:[])).all()).results;
  const n=rows.reduce((a,x)=>a+x.n,0);
  out.push('<article><h3><a href="/staff/records/'+k+'">'+esc(specs[k].title)+'</a></h3><strong class="value">'+esc(n.toLocaleString('fa-IR'))+'</strong>'+rows.map(x=>'<p>'+esc(labels[x.state])+' · '+esc(x.n.toLocaleString('fa-IR'))+'</p>').join('')+'</article>');
 }
 return '<h2>پرونده‌های ثبت‌شده (دامنه مجاز شما)</h2><div class="cards">'+out.join('')+'</div>';
}

// The same revision lock and transaction marker used for state changes
// protect edits. Equal from/to states in the event log denote content edits.
export async function editRecord(db,u,k,id,input){
 if(!canWriteRecords(u,k)||!validWorkId(id)||!/^\d+$/.test(input.revision)||!Number.isSafeInteger(+input.revision)||+input.revision<1)return false;
 const title=clean(input.title,120),description=clean(input.description,1000);
 if(!title||!description)return false;
 const rev=+input.revision,event=crypto.randomUUID();
 const r=await db.batch([
 db.prepare("INSERT INTO staging_record_events(id,record_id,actor_id,from_state,to_state,revision) SELECT ?,id,?,state,state,revision+1 FROM staging_records WHERE id=? AND kind=? AND owner_id=? AND revision=? AND (title<>? OR description<>?) AND "+live).bind(event,u.id,id,k,u.id,rev,title,description,...args(u)),
 db.prepare("UPDATE staging_records SET title=?,description=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND revision=? AND EXISTS (SELECT 1 FROM staging_record_events WHERE id=? AND record_id=?)").bind(title,description,id,rev,event,id)]);
 return r[1]?.meta?.changes===1;
}
export async function recordDetailView(db,u,k,id){
 if(!canWriteRecords(u,k)||!validWorkId(id))return null;
 const row=await db.prepare("SELECT id,title,description,state,revision,updated_at FROM staging_records WHERE id=? AND kind=? AND owner_id=? AND "+live).bind(id,k,u.id,...args(u)).first();
 if(!row)return null;
 const history=(await db.prepare("SELECT e.from_state,e.to_state,e.revision,e.created_at FROM staging_record_events e JOIN staging_records r ON r.id=e.record_id WHERE r.id=? AND r.kind=? AND r.owner_id=? AND "+live+" ORDER BY e.revision DESC LIMIT 100").bind(id,k,u.id,...args(u)).all()).results;
 const base='/staff/records/'+k;
 const form='<form method="post" action="'+base+'/'+esc(id)+'/edit">'+hidden('csrf',u.csrf)+hidden('revision',row.revision)+'<label>عنوان<input name="title" maxlength="120" value="'+esc(row.title)+'" required></label><label>شرح<textarea name="description" maxlength="1000" required>'+esc(row.description)+'</textarea></label><button>ذخیره اصلاحات</button></form>';
 const events=history.map(e=>'<li>'+esc(e.from_state===null?'ایجاد پرونده':e.from_state===e.to_state?'ویرایش شرح و عنوان':'تغییر وضعیت: '+(labels[e.from_state]||e.from_state)+' به '+(labels[e.to_state]||e.to_state))+' · نسخه '+esc(e.revision)+' · <small>'+esc(e.created_at)+'</small></li>').join('');
 return '<p><a href="'+base+'">بازگشت به فهرست</a></p><h1>'+esc(row.title)+'</h1><p>'+esc(labels[row.state])+' · نسخه '+esc(row.revision)+'</p><article><h2>ویرایش پرونده</h2>'+form+'</article><article><h2>تاریخچه تغییرات</h2><ul>'+events+'</ul></article>';
}
