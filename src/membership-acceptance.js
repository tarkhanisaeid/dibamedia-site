import {recordId} from './operations.js';
import {esc} from './media.js';
const categories="('charter','membership','cooperation','rights')";
export async function membershipRules(db,id,locale){
 const {results}=await db.prepare("SELECT d.id,d.title,d.version,d.category,d.locale,CASE WHEN a.document_id IS NULL THEN 0 ELSE 1 END AS accepted FROM consortium_documents d LEFT JOIN membership_document_acceptances a ON a.document_id=d.id AND a.inquiry_id=? AND a.document_version=d.version WHERE d.status='published' AND d.category IN "+categories+" AND (d.locale=? OR (d.locale='fa' AND NOT EXISTS(SELECT 1 FROM consortium_documents x WHERE x.category=d.category AND x.locale=? AND x.status='published'))) ORDER BY d.category").bind(id,locale,locale).all();
 return results;
}
export async function acceptMembershipRule(db,{id,email,documentId,version,confirm}){
 if(!recordId(id)||typeof email!=='string'||typeof documentId!=='string'||documentId.length>100||!/^[a-zA-Z0-9-]+$/.test(documentId)||!Number.isSafeInteger(version)||version<1||confirm!=='yes')throw new TypeError('Invalid acceptance');
 const result=await db.prepare("INSERT INTO membership_document_acceptances(inquiry_id,document_id,document_version) SELECT m.inquiry_id,d.id,d.version FROM membership_applications m JOIN inquiries i ON i.id=m.inquiry_id JOIN consortium_documents d ON d.id=? WHERE m.inquiry_id=? AND lower(i.email)=? AND m.status IN ('review','needs_revision','approved') AND d.status='published' AND d.version=? AND d.category IN "+categories+" ON CONFLICT(inquiry_id,document_id) DO NOTHING").bind(documentId,id,email.trim().toLowerCase(),version).run();
 return result.meta.changes===1;
}
export function rulesPanel(row,locale){
 if(!['review','needs_revision','approved'].includes(row.membership_status))return '';
 const fa=locale==='fa',h=(k,v)=>'<input type="hidden" name="'+k+'" value="'+esc(String(v))+'">';
 return '<section class="join-card"><h3>'+(fa?'پذیرش مقررات مصوب':'Accept published membership rules')+'</h3>'+(!row.rules?.length?'<p>'+(fa?'هنوز مقررات مصوبی برای پذیرش منتشر نشده است.':'No approved rules are published for acceptance yet.')+'</p>':row.rules.map(d=>'<article><h4>'+esc(d.title)+'</h4><p>'+(fa?'نسخه ':'Version ')+esc(String(d.version))+' · '+esc(d.locale)+'</p><p><a href="'+(d.locale==='en'?'/en/documents/':'/documents/')+'">'+(fa?'مطالعه متن سند':'Read document')+'</a></p>'+(d.accepted?'<p>'+(fa?'پذیرش ثبت شده':'Accepted')+'</p>':'<form method="post" action="/track?lang='+locale+'">'+h('reference',row.reference)+h('email',row.email)+h('document_id',d.id)+h('document_version',d.version)+'<label><input type="checkbox" name="accept_rule" value="yes" required>'+(fa?'این نسخه را مطالعه کرده و می‌پذیرم.':'I have read and accept this version.')+'</label><button class="btn">'+(fa?'ثبت پذیرش':'Record acceptance')+'</button></form>')+'</article>').join(''))+'</section>';
}
