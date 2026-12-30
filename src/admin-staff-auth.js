// Staged authentication module: deliberately NOT imported by admin routes.
// The existing administrator login and route guard remain unchanged.
import {roles} from './admin-permissions.js';

export const STAFF_COOKIE = '__Host-diba_staff';
export const STAFF_TTL_SECONDS = 7200;
const HEX = /^[0-9a-f]{64}$/;
const enc = new TextEncoder();
const hex = bytes => Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2,'0')).join('');
const unhex = value => Uint8Array.from(value.match(/../g), b => parseInt(b,16));
const sha256 = async value => hex(await crypto.subtle.digest('SHA-256',enc.encode(value)));
const validRole = role => role !== 'admin' && roles.includes(role);

// Versioned password verifier; old 256-bit keys remain valid. Pepper is a
// Worker-only secret; the database contains only a salt and derived verifier.
const passwordOk=p=>typeof p==='string'&&p.length>=12&&p.length<=128;
async function derivePassword(password,pepper,salt){
 if(!passwordOk(password)||!HEX.test(pepper))throw new TypeError('Invalid password');
 const hk=await crypto.subtle.importKey('raw',unhex(pepper),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const seed=await crypto.subtle.sign('HMAC',hk,enc.encode('diba-staff-password:v1\n'+password));
 const pk=await crypto.subtle.importKey('raw',seed,'PBKDF2',false,['deriveBits']);
 return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:unhex(salt),iterations:100000},pk,256));
}
export async function passwordDigest(password,pepper){
 const salt=hex(crypto.getRandomValues(new Uint8Array(16)));
 return 'p1$'+salt+'$'+await derivePassword(password,pepper,salt);
}
export async function matchesPassword(password,pepper,stored){
 if(!passwordOk(password)||!HEX.test(pepper)||typeof stored!=='string'||!/^p1\$[a-f0-9]{32}\$[a-f0-9]{64}$/.test(stored))return false;
 const [,salt,expected]=stored.split('$');
 const actual=await derivePassword(password,pepper,salt);
 const k=await crypto.subtle.importKey('raw',unhex(expected),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const a=await crypto.subtle.importKey('raw',unhex(actual),{name:'HMAC',hash:'SHA-256'},false,['verify']);
 return crypto.subtle.verify('HMAC',a,await crypto.subtle.sign('HMAC',k,enc.encode('compare')),enc.encode('compare'));
}

function secureOrigin(request){
 const url = new URL(request.url);
 return url.protocol === 'https:' ? url.origin : null;
}
function validPost(request,origin){
 return Boolean(origin && request.method === 'POST' && request.headers.get('Origin') === origin);
}
function readToken(request){
 const values = (request.headers.get('Cookie') || '').split(';').map(v=>v.trim()).filter(v=>v.startsWith(STAFF_COOKIE+'='));
 if(values.length !== 1)return null;
 const token = values[0].slice(STAFF_COOKIE.length+1);
 return HEX.test(token) ? token : null;
}
const tokenDigest = (origin,token) => sha256('diba-staff-session:v1\n'+origin+'\n'+token);
const csrfData = origin => enc.encode('diba-staff-csrf:v1\n'+origin);
const csrfKey = token => crypto.subtle.importKey('raw',unhex(token),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
async function csrfValue(origin,token){
 return hex(await crypto.subtle.sign('HMAC',await csrfKey(token),csrfData(origin)));
}
function cookie(token,age){
 return STAFF_COOKIE+'='+token+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+age;
}
export const clearStaffCookie = () => cookie('',0);

// Credential is the 256-bit generated key from createStaff, never a human password.
// No account activation here; disabled accounts cannot establish a session.
export async function loginStaff(db,request,email,key,pepper){
 const origin=secureOrigin(request);
 if(!validPost(request,origin)||typeof email!=='string'||typeof key!=='string'||!passwordOk(key))return null;
 email=email.trim().toLowerCase();
 if(!email||email.length>254)return null;
 let credential;
 if(HEX.test(key))credential=await sha256(key);
 // The exact verifier still has to match in the atomic session INSERT.
 if(HEX.test(pepper)){
  const row=await db.prepare("SELECT credential_digest FROM admin_staff WHERE email=? COLLATE NOCASE AND status='active'").bind(email).first();
  if(row?.credential_digest?.startsWith('p1$')&&await matchesPassword(key,pepper,row.credential_digest))credential=row.credential_digest;
 }
 if(!credential)return null;
 const token=hex(crypto.getRandomValues(new Uint8Array(32)));
 const digest=await tokenDigest(origin,token);
 // Check credential and status within the atomic write, not in a prior read.
 const result=await db.batch([
  db.prepare("INSERT INTO admin_staff_sessions(token_digest,staff_id,expires_at) SELECT ?,id,datetime('now','+' || ? || ' seconds') FROM admin_staff WHERE email=? COLLATE NOCASE AND credential_digest=? AND status='active' AND role IN ('commercial_manager','commercial_operator','content_manager','finance_officer','viewer')").bind(digest,STAFF_TTL_SECONDS,email,credential),
  db.prepare("UPDATE admin_staff SET last_login_at=CURRENT_TIMESTAMP WHERE id=(SELECT staff_id FROM admin_staff_sessions WHERE token_digest=?)").bind(digest)
 ]);
 if(result[0]?.meta?.changes!==1)return null;
 return {setCookie:cookie(token,STAFF_TTL_SECONDS)};
}

export async function staffIdentity(db,request){
 const origin=secureOrigin(request),token=readToken(request);
 if(!origin||!token)return null;
 const sessionDigest=await tokenDigest(origin,token);
 const row=await db.prepare("SELECT a.id,a.email,a.role FROM admin_staff_sessions s JOIN admin_staff a ON a.id=s.staff_id WHERE s.token_digest=? AND s.revoked_at IS NULL AND datetime(s.expires_at)>CURRENT_TIMESTAMP AND a.status='active'").bind(sessionDigest).first();
 if(!row||!validRole(row.role))return null;
 return {id:row.id,email:row.email,role:row.role,sessionDigest,csrf:await csrfValue(origin,token)};
}

// Mutating staff routes must call this AND staffIdentity/route authorization.
export async function verifyStaffCsrf(request,submitted){
 const origin=secureOrigin(request),token=readToken(request);
 if(!validPost(request,origin)||!token||typeof submitted!=='string'||!HEX.test(submitted))return false;
 return crypto.subtle.verify('HMAC',await csrfKey(token),unhex(submitted),csrfData(origin));
}

export async function logoutStaff(db,request,submitted){
 if(!await verifyStaffCsrf(request,submitted))return null;
 const origin=secureOrigin(request),token=readToken(request);
 await db.prepare("UPDATE admin_staff_sessions SET revoked_at=CURRENT_TIMESTAMP WHERE token_digest=? AND revoked_at IS NULL").bind(await tokenDigest(origin,token)).run();
 return {setCookie:clearStaffCookie()};
}

