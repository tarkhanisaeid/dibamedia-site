const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const stages={assigned:'ارجاع‌شده',in_progress:'در حال انجام',submitted:'منتظر بررسی',approved:'تأییدشده'};
const actions={create:'ایجاد و ارجاع',reassign:'ارجاع مجدد',start:'شروع',submit:'ارسال برای بررسی',return:'بازگشت برای اصلاح',approve:'تأیید'};
const kind=x=>x==='task'?'وظیفه':'پرونده تجاری';
const hidden=(name,value)=>'<input type="hidden" name="'+esc(name)+'" value="'+esc(value)+'">';
const csrf=user=>hidden('csrf',user.csrf);
const options=operators=>operators.map(o=>'<option value="'+esc(o.id)+'">'+esc(o.display_name)+'</option>').join('');
const link=id=>'/staff/work/'+esc(id);
export function workListView(user,rows,operators){
 const manager=user.role==='commercial_manager';
 const create=manager?'<article><h2>ایجاد و تخصیص</h2>'+(operators.length?'<form method="post" action="/staff/work/create">'+csrf(user)+'<label>نوع<select name="kind"><option value="task">وظیفه</option><option value="case">پرونده تجاری</option></select></label><label>عنوان<input name="title" maxlength="120" required></label><label>شرح<textarea name="summary" maxlength="500" required></textarea></label><label>کارشناس<select name="assignee" required>'+options(operators)+'</select></label><button>ایجاد و ارجاع</button></form>':'<p>کارشناس فعال برای ارجاع وجود ندارد.</p>')+'</article>':'';
 return '<p><a href="/staff">بازگشت به داشبورد</a></p><h1>'+(manager?'کارتابل ارجاع و بررسی':'میز کار شخصی')+'</h1><p>'+(manager?'فقط پرونده‌ها و وظایف ایجادشده توسط شما':'فقط پرونده‌ها و وظایف تخصیص‌یافته به شما')+'</p>'+create+'<article><h2>فهرست کارها (حداکثر ۱۰۰)</h2>'+(rows.length?rows.map(r=>'<p><a href="'+link(r.id)+'">'+esc(r.title)+'</a> · '+kind(r.kind)+' · '+esc(stages[r.stage]||r.stage)+' · <small>'+esc(r.updated_at)+'</small></p>').join(''):'<p>هنوز کاری برای نمایش وجود ندارد.</p>')+'</article>';
}
export function workDetailView(user,row,operators){
 const manager=user.role==='commercial_manager';
 const allowed=manager?(row.stage==='submitted'?['return','approve']:[]):row.stage==='assigned'?['start']:row.stage==='in_progress'?['submit']:[];
 const fields=csrf(user)+hidden('revision',row.revision);
 const controls=allowed.map(action=>'<form method="post" action="'+link(row.id)+'/transition">'+fields+hidden('action',action)+'<button>'+actions[action]+'</button></form>').join('');
 const choices=operators.filter(o=>o.id!==row.assigned_to);
 const reassign=manager&&['assigned','in_progress'].includes(row.stage)&&choices.length?'<form method="post" action="'+link(row.id)+'/assign">'+fields+'<label>کارشناس جایگزین<select name="assignee" required>'+options(choices)+'</select></label><button>ارجاع مجدد</button></form>':'';
 return '<p><a href="/staff/work">بازگشت به کارتابل</a></p><h1>'+esc(row.title)+'</h1><p>'+kind(row.kind)+' · '+esc(stages[row.stage]||row.stage)+'</p><article><h2>شرح کار</h2><p class="work-summary">'+esc(row.summary)+'</p>'+(manager?'<p>کارشناس: '+esc(row.assignee_name)+(row.assignee_status==='disabled'?' (غیرفعال)':'')+'</p>':'')+controls+reassign+'</article><article><h2>تاریخچه قابل مشاهده</h2>'+row.history.map(e=>'<p>'+esc(actions[e.action]||e.action)+' · '+esc(stages[e.to_stage]||e.to_stage)+' · <small>'+esc(e.created_at)+'</small></p>').join('')+'</article>';
}
