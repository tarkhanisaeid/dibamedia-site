import {recordId} from './operations.js';
import {esc} from './media.js';
export async function requestEvidence(db,data,user){
 if(user.role!=='admin'||!user.email||!recordId(data.id)||data.confirm!=='yes'||typeof data.title!=='string'||!data.title.trim()||data.title.length>180||typeof data.instructions!=='string'||data.instructions.length>2000)throw new TypeError('Invalid evidence request');
 const result=await db.prepare("INSERT INTO membership_evidence_requests(id,inquiry_id,title,instructions,actor) SELECT ?,inquiry_id,?,?,? FROM membership_applications WHERE inquiry_id=? AND status IN ('review','needs_revision') AND (SELECT COUNT(*) FROM membership_evidence_requests e WHERE e.inquiry_id=membership_applications.inquiry_id)<20").bind(crypto.randomUUID(),data.title.trim(),data.instructions.trim(),user.email,data.id).run();
 return result.meta.changes===1;
}
export function evidenceForm(row,user){
 if(!['review','needs_revision'].includes(row.status))return '';
 return '<form method="post" action="/admin/membership-applications/evidence-access"><input type="hidden" name="csrf" value="'+esc(user.csrf)+'"><input type="hidden" name="id" value="'+esc(row.inquiry_id)+'"><label><input type="checkbox" name="confirm" value="yes" required>صدور کلید جدید و ابطال کلید قبلی</label><button>صدور کلید موقت مدارک</button></form>'+'<form method="post" action="/admin/membership-applications/evidence"><input type="hidden" name="csrf" value="'+esc(user.csrf)+'"><input type="hidden" name="id" value="'+esc(row.inquiry_id)+'"><label>عنوان مدرک مورد نیاز<input name="title" required maxlength="180"></label><label>راهنمای ارائه مدرک<textarea name="instructions" maxlength="2000"></textarea></label><label><input type="checkbox" name="confirm" value="yes" required>تأیید درخواست مدرک</label><button>ثبت درخواست مدرک</button></form>';
}

export async function saveEvidence(db,credentials,file){
 const {id,email,requestId,key}=credentials;
 if(typeof key!=='string'||!/^[a-f0-9]{64}$/.test(key))throw new TypeError('Invalid access key');
 const accessHash=await credentialHash(key);
 if(!recordId(id)||!recordId(requestId)||typeof email!=='string'||email.length>254||!file||typeof file.arrayBuffer!=='function'||file.size<1||file.size>524288)throw new TypeError('Invalid evidence');
 const bytes=new Uint8Array(await file.arrayBuffer());
 if(bytes.length!==file.size)throw new TypeError('Invalid file length');
 const starts=(signature)=>signature.every((v,i)=>bytes[i]===v);
 const mime=starts([37,80,68,70,45])?'application/pdf':starts([255,216,255])?'image/jpeg':starts([137,80,78,71,13,10,26,10])?'image/png':'';
 if(!mime||mime!==file.type)throw new TypeError('Unsupported file');
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 const filename=String(file.name||'document').replace(/[^\p{L}\p{N}._ -]/gu,'_').slice(0,120)||'document';
 const fileId=crypto.randomUUID();
 const result=await db.batch([
 db.prepare("INSERT INTO membership_evidence_files(id,request_id,filename,mime_type,byte_size,sha256,content) SELECT ?,e.id,?,?,?,?,? FROM membership_evidence_requests e JOIN membership_applications m ON m.inquiry_id=e.inquiry_id JOIN inquiries i ON i.id=m.inquiry_id WHERE e.id=? AND e.inquiry_id=? AND lower(i.email)=? AND e.status='open' AND m.status IN ('review','needs_revision') AND EXISTS(SELECT 1 FROM membership_evidence_access a WHERE a.inquiry_id=e.inquiry_id AND a.credential_hash=? AND a.expires>?) AND COALESCE((SELECT SUM(byte_size) FROM membership_evidence_files),0)+?<=52428800").bind(fileId,filename,mime,bytes.length,hash,bytes.buffer,requestId,id,email.trim().toLowerCase(),accessHash,Math.floor(Date.now()/1000),bytes.length),
 db.prepare("UPDATE membership_evidence_requests SET status='submitted' WHERE id=? AND status='open' AND EXISTS(SELECT 1 FROM membership_evidence_files WHERE id=? AND request_id=?)").bind(requestId,fileId,requestId)
 ]);
 return result[0].meta.changes===1;
}

async function credentialHash(key){
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('evidence:'+key))),b=>b.toString(16).padStart(2,'0')).join('');
}
export async function issueEvidenceAccess(db,data,user){
 if(user.role!=='admin'||!user.email||!recordId(data.id)||data.confirm!=='yes')throw new TypeError('Invalid access request');
 const key=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
 const result=await db.prepare("INSERT INTO membership_evidence_access(inquiry_id,credential_hash,expires,actor) SELECT inquiry_id,?,?,? FROM membership_applications WHERE inquiry_id=? AND status IN ('review','needs_revision') ON CONFLICT(inquiry_id) DO UPDATE SET credential_hash=excluded.credential_hash,expires=excluded.expires,actor=excluded.actor,created_at=CURRENT_TIMESTAMP").bind(await credentialHash(key),Math.floor(Date.now()/1000)+86400,user.email,data.id).run();
 return result.meta.changes===1?key:null;
}

export async function reviewEvidence(db,data,user){
 if(user.role!=='admin'||!user.email||!recordId(data.id)||!['accepted','rejected'].includes(data.next)||data.confirm!=='yes'||typeof data.note!=='string'||!data.note.trim()||data.note.length>2000)throw new TypeError('Invalid review');
 const event=crypto.randomUUID();
 const result=await db.batch([
 db.prepare("INSERT INTO membership_evidence_reviews(id,request_id,decision,note,actor) SELECT ?,e.id,?,?,? FROM membership_evidence_requests e JOIN membership_applications m ON m.inquiry_id=e.inquiry_id WHERE e.id=? AND e.status='submitted' AND m.status IN ('review','needs_revision')").bind(event,data.next,data.note.trim(),user.email,data.id),
 db.prepare("UPDATE membership_evidence_requests SET status=? WHERE id=? AND status='submitted' AND EXISTS(SELECT 1 FROM membership_evidence_reviews WHERE id=? AND request_id=?)").bind(data.next,data.id,event,data.id)
 ]);
 return result[1].meta.changes===1;
}
export async function downloadEvidence(db,id,user){
 if(user.role!=='admin'||!recordId(id))return new Response('Not found',{status:404});
 const row=await db.prepare("SELECT content,mime_type FROM membership_evidence_files WHERE id=?").bind(id).first();
 if(!row)return new Response('Not found',{status:404});
 const ext={'application/pdf':'pdf','image/jpeg':'jpg','image/png':'png'}[row.mime_type];
 if(!ext)return new Response('Not found',{status:404});
 return new Response(new Uint8Array(row.content),{headers:{'Content-Type':'application/octet-stream','Content-Disposition':'attachment; filename="evidence-'+id+'.'+ext+'"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox",'Referrer-Policy':'no-referrer'}});
}

export async function requestEvidenceRevision(db,data,user){
 if(user.role!=='admin'||!user.email||!recordId(data.id)||data.confirm!=='yes'||typeof data.instructions!=='string'||!data.instructions.trim()||data.instructions.length>2000)throw new TypeError('Invalid revision');
 const id=crypto.randomUUID();
 const result=await db.batch([
 db.prepare("INSERT INTO membership_evidence_requests(id,inquiry_id,title,instructions,actor) SELECT ?,e.inquiry_id,e.title,?,? FROM membership_evidence_requests e JOIN membership_applications m ON m.inquiry_id=e.inquiry_id WHERE e.id=? AND e.status='rejected' AND m.status IN ('review','needs_revision') AND NOT EXISTS(SELECT 1 FROM membership_evidence_revisions v WHERE v.previous_request_id=e.id) AND (SELECT COUNT(*) FROM membership_evidence_requests x WHERE x.inquiry_id=e.inquiry_id)<20").bind(id,data.instructions.trim(),user.email,data.id),
 db.prepare("INSERT INTO membership_evidence_revisions(request_id,previous_request_id) SELECT id,? FROM membership_evidence_requests WHERE id=?").bind(data.id,id)
 ]);
 return result[0].meta.changes===1;
}
