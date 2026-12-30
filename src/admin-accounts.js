import {staffSchema} from './admin-accounts-schema.js';
import {passwordDigest} from './admin-staff-auth.js';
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
export async function createStaff(db,actor,input,pepper){
 requireAdmin(actor);
 const email=String(input.email||'').trim().toLowerCase(),name=String(input.display_name||'').trim(),role=input.role;
 if(email.length>254||!/^([^\s@]+)@([^\s@]+\.[^\s@]+)$/.test(email)||!name||name.length>120||role==='admin'||!roles.includes(role))throw new Error('Invalid staff account');
 const id=crypto.randomUUID(),key=hex(crypto.getRandomValues(new Uint8Array(32))),hash=input.password===undefined?await digest(key):await passwordDigest(input.password,pepper);
 await db.batch([db.prepare("INSERT INTO admin_staff(id,email,display_name,role,credential_digest) VALUES(?,?,?,?,?)").bind(id,email,name,role,hash),db.prepare("INSERT INTO admin_staff_audit(id,actor_id,action,target_id) VALUES(?,?,?,?)").bind(crypto.randomUUID(),actor.email,'create_disabled',id)]);
 return input.password===undefined?{id,key}:{id};
}
// All lifecycle writes are administrator-only and use optimistic revisions.
async function changeStaff(db,actor,id,revision,action,options={}){
 requireAdmin(actor);
 if(typeof id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)||!Number.isSafeInteger(revision)||revision<1)throw new TypeError('Invalid staff revision');
 const changes={
  activate:{where:" AND status='disabled'",set:"status='active'"},
  disable:{where:" AND status='active'",set:"status='disabled'"},
  rotate_key:{where:'',set:'credential_digest=?'},
  reset_password:{where:'',set:'credential_digest=?'},
  change_role:{where:'',set:'role=?'}
 };
 const spec=changes[action];
 if(!spec)throw new TypeError('Invalid staff action');
 const auditId=crypto.randomUUID();
 const key=action==='rotate_key'?hex(crypto.getRandomValues(new Uint8Array(32))):null;
 const hash=key?await digest(key):action==='reset_password'?await passwordDigest(options.password,options.pepper):null;
 if(action==='change_role'&&(options.role==='admin'||!roles.includes(options.role)))throw new TypeError('Invalid role');
 const values=hash?[hash]:action==='change_role'?[options.role]:[];
 // The audit row is a transaction-local marker for an exact revision match.
 const marker='EXISTS (SELECT 1 FROM admin_staff_audit WHERE id=? AND target_id=?)';
 const result=await db.batch([
  db.prepare("INSERT INTO admin_staff_audit(id,actor_id,action,target_id) SELECT ?,?,?,id FROM admin_staff WHERE id=? AND revision=?"+spec.where).bind(auditId,actor.email,action,id,revision),
  db.prepare("UPDATE admin_staff SET "+spec.set+",revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND revision=? AND "+marker).bind(...values,id,revision,auditId,id),
  db.prepare("UPDATE admin_staff_sessions SET revoked_at=CURRENT_TIMESTAMP WHERE staff_id=? AND revoked_at IS NULL AND "+marker).bind(id,auditId,id)
 ]);
 if(result[1]?.meta?.changes!==1)return {changed:false};
 return key?{changed:true,key}:{changed:true};
}
export const activateStaff=(db,actor,id,revision)=>changeStaff(db,actor,id,revision,'activate');
export const disableStaff=(db,actor,id,revision)=>changeStaff(db,actor,id,revision,'disable');
export const rotateStaffKey=(db,actor,id,revision)=>changeStaff(db,actor,id,revision,'rotate_key');


export const resetStaffPassword=(db,actor,id,revision,password,pepper)=>changeStaff(db,actor,id,revision,'reset_password',{password,pepper});
export const changeStaffRole=(db,actor,id,revision,role)=>changeStaff(db,actor,id,revision,'change_role',{role});
