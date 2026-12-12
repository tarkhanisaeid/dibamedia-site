import { editorView } from './editor-view.js';
import { historyView } from './history-view.js';
import { identity } from './auth.js';
const headers = {'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",'Referrer-Policy':'no-referrer'};
const escape = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const page = (body,status=200) => new Response('<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>مدیریت دیبامدیا</title><style>body{background:#080a09;color:#eee;font:16px system-ui;max-width:1000px;margin:40px auto;padding:24px}h1{color:#12b3a1}h2{color:#c9962a}a{color:#12b3a1}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:16px}article{border:1px solid #34413d;padding:20px;border-radius:12px}strong{font-size:30px;display:block}small{color:#bbb}</style><main>'+body+'</main></html>',{status,headers});
export async function admin(request,env) {
  const user = await identity(request,env);
  if (!user) return page('<h1>دسترسی محدود</h1><p>ورود معتبر و مجوز فعال مدیریت لازم است.</p>',403);
  const path = new URL(request.url).pathname;
  if (request.method !== 'GET') return new Response(null,{status:405,headers:{...headers,Allow:'GET'}});
  if (path === '/admin/history') {
    const params=new URL(request.url).searchParams;
    try {
      const before=params.has('before')?Number(params.get('before')):Number.MAX_SAFE_INTEGER;
      return page(await historyView(env.CMS_DB,{locale:params.get('lang')||'fa',section:params.get('section'),actor:user,before}));
    } catch (error) {
      return page('<h1>خطا در دریافت تاریخچه</h1>',error instanceof TypeError?400:503);
    }
  }
  if (path === '/admin/content') {
    try { return page(await editorView(env.CMS_DB,new URL(request.url).searchParams.get('lang')||'fa')); }
    catch { return page('<h1>خطا در دریافت محتوا</h1>',503); }
  }
  if (path !== '/admin' && path !== '/admin/') return page('<h1>صفحه یافت نشد</h1>',404);
  try {
    const results = await env.CMS_DB.batch([
      env.CMS_DB.prepare("SELECT COUNT(*) AS n FROM content WHERE locale='fa'"),
      env.CMS_DB.prepare("SELECT COUNT(*) AS n FROM content WHERE locale='en'"),
      env.CMS_DB.prepare("SELECT COUNT(*) AS n FROM media"),
      env.CMS_DB.prepare("SELECT COUNT(*) AS n FROM content WHERE published IS NOT NULL")
    ]);
    const labels=['بخش‌های فارسی','بخش‌های انگلیسی','رسانه‌ها','بخش‌های منتشرشده'];
    return page('<h1>دیبامدیا | پنل مدیریت</h1><p>'+escape(user.email)+' — '+escape(user.role)+'</p><h2>داشبورد محتوا</h2><div class="grid">'+labels.map((label,i)=>'<article>'+label+'<strong>'+escape(results[i].results[0].n)+'</strong></article>').join('')+'</div><h2>مدیریت سایت</h2><p>نسخه اولیه؛ فقط مشاهده آمار. ویرایش و انتشار هنوز فعال نیست.</p><a href="/admin/content">مدیریت محتوای فارسی و انگلیسی</a> | <a href="/">مشاهده سایت عمومی</a>');
  } catch {return page('<h1>خطا در دریافت اطلاعات</h1>',503);}
}
