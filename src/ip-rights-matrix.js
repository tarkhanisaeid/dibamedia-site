import {recordId} from './operations.js';
import {rightTypes} from './ip-rights.js';
import {esc} from './media.js';
const labels={broadcast:'پخش',digital:'دیجیتال',adaptation:'اقتباس',publishing:'نشر',merchandise:'محصولات جانبی',advertising:'تبلیغات',localization:'بومی‌سازی',events:'رویدادها',other:'سایر'};
const validDate=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
export function matrixCell(grants,type,territory){
 const matches=grants.filter(g=>g.right_type===type&&(territory==='WORLD'||g.territory==='WORLD'||g.territory===territory));
 const active=matches.filter(g=>g.status==='active');
 return {state:active.some(g=>g.exclusivity==='exclusive')?'exclusive':active.length?'nonexclusive':matches.some(g=>g.status==='draft')?'draft':'unknown',count:matches.length};
}
export async function rightsMatrix(db,user,params){
 if(user?.role!=='admin')throw new TypeError('Admin required');
 const items=(await db.prepare('SELECT id,title_fa,title_en FROM ip_catalog ORDER BY title_fa LIMIT 500').all()).results;
 const id=params.get('id')||items[0]?.id||'',today=new Date().toISOString().slice(0,10),start=params.get('start')||today,end=params.get('end')||today;
 if(!validDate(start)||!validDate(end)||end<start||(id&&!recordId(id)))throw new TypeError('Invalid matrix filter');
 const territories=['IR','CN','RU','TR','WORLD'];
 const grants=id?(await db.prepare("SELECT right_type,territory,exclusivity,status FROM ip_rights_grants WHERE ip_id=? AND status IN ('active','draft') AND starts_on<=? AND ends_on>=?").bind(id,end,start).all()).results:[];
 const states={exclusive:'انحصار ثبت‌شده',nonexclusive:'واگذاری غیرانحصاری',draft:'پیش‌نویس',unknown:'بدون واگذاری ثبت‌شده'};
 return '<article><h2>ماتریس حقوق آثار</h2><p>نتیجه صرفاً بر اساس واگذاری‌های ثبت‌شده است؛ مالکیت و اختیار فروش باید جداگانه احراز شود. ستون جهانی شامل هر قلمرو ملی نیز هست.</p><form method="get" action="/admin/ip-rights"><label>اثر<select name="id">'+items.map(i=>'<option value="'+esc(i.id)+'"'+(i.id===id?' selected':'')+'>'+esc(i.title_fa||i.title_en)+'</option>').join('')+'</select></label><label>از<input type="date" name="start" value="'+esc(start)+'" required></label><label>تا<input type="date" name="end" value="'+esc(end)+'" required></label><button>نمایش ماتریس</button></form>'+(id?'<div style="overflow:auto"><table><thead><tr><th>نوع حقوق</th>'+territories.map(t=>'<th>'+esc(t)+'</th>').join('')+'</tr></thead><tbody>'+rightTypes.map(t=>'<tr><th>'+esc(labels[t])+'</th>'+territories.map(c=>{const cell=matrixCell(grants,t,c);return '<td>'+esc(states[cell.state])+' ('+cell.count+')</td>'}).join('')+'</tr>').join('')+'</tbody></table></div>':'<p>اثری ثبت نشده است.</p>')+'</article>';
}
