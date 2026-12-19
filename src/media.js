import {isMediaId} from './media-slots.js';
import {validOrigin,validCsrf} from './auth.js';
export const MAX_IMAGE=1000000, MEDIA_BUDGET=80000000, MAX_ITEMS=160;
export const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const isRaster=(a,mime)=>{
 if(mime==='image/png') return a.length>=33&&[137,80,78,71,13,10,26,10].every((b,i)=>a[i]===b)&&String.fromCharCode(...a.subarray(12,16))==='IHDR';
 if(mime==='image/jpeg') return a.length>=16&&a[0]===255&&a[1]===216&&a[2]===255&&a[a.length-2]===255&&a[a.length-1]===217;
 if(mime==='image/webp') return a.length>=20&&String.fromCharCode(...a.subarray(0,4))==='RIFF'&&String.fromCharCode(...a.subarray(8,12))==='WEBP'&&['VP8 ','VP8L','VP8X'].includes(String.fromCharCode(...a.subarray(12,16)));
 return false;
};
export async function listMedia(db){
 const {results}=await db.prepare('SELECT m.id,m.mime,m.bytes,m.alt_fa,m.alt_en,m.created_at,f.filename FROM media m JOIN media_files f ON f.id=m.id ORDER BY m.created_at DESC,m.id LIMIT 160').all();
 return results;
}
export async function checkMedia(db,ids){
 const unique=[...new Set(ids)];
 if(!unique.length)return;
 if(unique.some(id=>!isMediaId(id)))throw new TypeError('Invalid image reference');
 const {results}=await db.prepare('SELECT id FROM media_files WHERE id IN ('+unique.map(()=>'?').join(',')+')').bind(...unique).all();
 if(results.length!==unique.length)throw new TypeError('Unknown image reference');
}
export async function uploadMedia(request,env,actor){
 const max=MAX_IMAGE+32000, type=request.headers.get('Content-Type')||'', length=request.headers.get('Content-Length');
 if(!validOrigin(request)||!/^multipart\/form-data;/i.test(type)||length!==null&&(!/^\d+$/.test(length)||Number(length)>max))throw new TypeError('حجم یا نوع درخواست نامعتبر است.');
 const reader=request.body?.getReader();if(!reader)throw new TypeError('فایل انتخاب نشده است.');
 const chunks=[];let size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();throw new TypeError('حجم تصویر باید حداکثر یک مگابایت باشد.');}chunks.push(value);}}finally{reader.releaseLock();}
 const body=new Uint8Array(size);let offset=0;for(const c of chunks){body.set(c,offset);offset+=c.byteLength;}
 const data=await new Response(body,{headers:{'Content-Type':type}}).formData();
 for(const k of data.keys())if(data.getAll(k).length!==1)throw new TypeError('فیلد تکراری.');
 if(!await validCsrf(request,env,actor,data.get('csrf')))throw new TypeError('درخواست نامعتبر است.');
 const file=data.get('image');
 if(!(file instanceof File)||file.size<1||file.size>MAX_IMAGE)throw new TypeError('یک تصویر حداکثر یک مگابایتی انتخاب کنید.');
 const bytes=new Uint8Array(await file.arrayBuffer());
 if(!isRaster(bytes,file.type))throw new TypeError('تنها تصویر معتبر JPEG، PNG یا WebP پذیرفته می‌شود.');
 const alt=k=>{const s=data.get(k);if(typeof s!=='string'||s.length>300)throw new TypeError('توضیح تصویر بیش از حد طولانی است.');return s.trim();};
 const id=crypto.randomUUID(),name=(file.name||'image').replace(/[\x00-\x1f\x7f]/g,'').slice(0,150)||'image',fa=alt('alt_fa'),en=alt('alt_en');
 const db=env.CMS_DB;
 // Compare exact bytes, not filenames or descriptions. Keep the existing record intact.
 const duplicate=await db.prepare('SELECT m.id FROM media m JOIN media_files f ON f.id=m.id WHERE m.bytes=? AND m.mime=? AND f.data=? LIMIT 1').bind(bytes.byteLength,file.type,bytes.buffer).first();
 if(duplicate)return {id:duplicate.id,locale:data.get('locale'),section:data.get('section'),duplicate:true};
 const result=await db.batch([
 db.prepare('INSERT INTO media(id,object_key,mime,bytes,alt_fa,alt_en) SELECT ?,?,?,?,?,? WHERE (SELECT COALESCE(SUM(bytes),0) FROM media)+?<=? AND (SELECT COUNT(*) FROM media)< ?').bind(id,'d1/'+id,file.type,bytes.byteLength,fa,en,bytes.byteLength,MEDIA_BUDGET,MAX_ITEMS),
 db.prepare('INSERT INTO media_files(id,filename,data) SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM media WHERE id=?)').bind(id,name,bytes.buffer,id),
 db.prepare("INSERT INTO audit_log(actor,action,target) SELECT ?,'upload_media',? WHERE EXISTS(SELECT 1 FROM media_files WHERE id=?)").bind(actor.email,id,id)
 ]);
 if(result[1].meta.changes!==1)throw new TypeError('ظرفیت کتابخانه رسانه تکمیل شده است.');
 return {id,locale:data.get('locale'),section:data.get('section')};
}
export async function serveMedia(db,id,privateAccess=false,head=false){
 if(!isMediaId(id))return new Response('Not found',{status:404,headers:{'Cache-Control':'no-store'}});
 // An uploaded but unpublished image is visible only to the administrator.
 const where=privateAccess?'':" AND (EXISTS(SELECT 1 FROM content c,json_each(c.published) j WHERE c.published IS NOT NULL AND (j.key='image' OR j.key GLOB 'image_[0-9]*') AND j.value=m.id) OR EXISTS(SELECT 1 FROM ip_catalog i WHERE i.status='published' AND m.id IN (i.poster_media_id,i.gallery_1,i.gallery_2,i.gallery_3,i.gallery_4)) OR EXISTS(SELECT 1 FROM site_updates u WHERE u.published IS NOT NULL AND json_extract(u.published,'$.image')=m.id AND (COALESCE(json_extract(u.published,'$.visible_from'),'')='' OR datetime(json_extract(u.published,'$.visible_from'))<=CURRENT_TIMESTAMP)) OR EXISTS(SELECT 1 FROM member_profiles p WHERE p.membership_status='active' AND p.published IS NOT NULL AND m.id IN (json_extract(p.published,'$.logo'),json_extract(p.published,'$.cover'))) OR EXISTS(SELECT 1 FROM home_showcase h WHERE h.status='published' AND h.media_id=m.id))";
 const row=await db.prepare('SELECT m.mime,m.bytes,f.data FROM media m JOIN media_files f ON f.id=m.id WHERE m.id=?'+where).bind(id).first();
 if(!row||!['image/png','image/jpeg','image/webp'].includes(row.mime))return new Response('Not found',{status:404,headers:{'Cache-Control':'no-store'}});
 const bytes=new Uint8Array(row.data);
 return new Response(head?null:bytes,{headers:{'Content-Type':row.mime,'Content-Length':String(bytes.byteLength),'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox",'Cross-Origin-Resource-Policy':'same-origin'}});
}
export async function imageMetadata(db,ids){
 const unique=[...new Set(ids.filter(isMediaId))];
 if(!unique.length)return new Map();
 const {results}=await db.prepare('SELECT m.id,m.alt_fa,m.alt_en,m.object_key FROM media m JOIN media_files f ON f.id=m.id WHERE m.id IN ('+unique.map(()=>'?').join(',')+')').bind(...unique).all();
 return new Map(results.map(r=>[r.id,r]));
}
