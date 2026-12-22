import {staffSchema} from './admin-accounts-schema.js';
import {roles} from './admin-permissions.js';
const requireAdmin=actor=>{if(actor?.role!=='admin'||actor.email!=='dibamedia-admin')throw new Error('Forbidden');};
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const digest=async value=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)));
export async function initializeStaff(db,actor){
 requireAdmin(actor);
 await db.batch(staffSchema.map(sql=>db.prepare(sql)));
}
export async function listStaff(db,actor){
 requireAdmin(actor);
 return (await db.prepare('SELECT id,email,display_name,role,status,created_at,last_login_at,revision FROM admin_staff ORDER BY created_at DESC LIMIT 200').all()).results;
}
export async function createStaff(db,actor,input){
 requireAdmin(actor);
 const email=String(input.email||'').trim().toLowerCase(),name=String(input.display_name||'').trim(),role=input.role;
 if(email.length>254||!/^([^\s@]+)@([^\s@]+\.[^\s@]+)$/.test(email)||!name||name.length>120||role==='admin'||!roles.includes(role))throw new Error('Invalid staff account');
 const id=crypto.randomUUID(),key=hex(crypto.getRandomValues(new Uint8Array(32))),hash=await digest(key);
 await db.batch([db.prepare("INSERT INTO admin_staff(id,email,display_name,role,credential_digest) VALUES(?,?,?,?,?)").bind(id,email,name,role,hash),db.prepare("INSERT INTO admin_staff_audit(id,actor_id,action,target_id) VALUES(?,?,?,?)").bind(crypto.randomUUID(),actor.email,'create_disabled',id)]);
 return {id,key};
}
export async function disableStaff(db,actor,id){
 requireAdmin(actor);
 await db.batch([db.prepare("UPDATE admin_staff SET status='disabled',revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(id),db.prepare("UPDATE admin_staff_sessions SET revoked_at=CURRENT_TIMESTAMP WHERE staff_id=? AND revoked_at IS NULL").bind(id),db.prepare("INSERT INTO admin_staff_audit(id,actor_id,action,target_id) SELECT ?,?,'disable',id FROM admin_staff WHERE id=?").bind(crypto.randomUUID(),actor.email,id)]);
}
