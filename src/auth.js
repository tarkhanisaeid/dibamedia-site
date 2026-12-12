// Independent, single-admin access. The random 256-bit key is a Worker secret,
// never a database value or a source-code value. No external identity provider.
const encoder = new TextEncoder();
const COOKIE = '__Host-diba_admin';
const TTL = 2 * 60 * 60;
const bytes = s => encoder.encode(s);
const hex = b => Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const unhex = s => Uint8Array.from(s.match(/../g),x=>parseInt(x,16));
const isKey = s => typeof s==='string' && /^[0-9a-f]{64}$/.test(s);
export const configured = env => isKey(env.CMS_ADMIN_KEY);
const keyFor = env => crypto.subtle.importKey('raw',unhex(env.CMS_ADMIN_KEY),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
const mac = async (key,message) => hex(await crypto.subtle.sign('HMAC',key,bytes(message)));
const validMac = (key,message,signature) => isKey(signature) &&
  crypto.subtle.verify('HMAC',key,unhex(signature),bytes(message));
const cookie = (value,age) => COOKIE+'='+value+'; Path=/; Max-Age='+age+'; Secure; HttpOnly; SameSite=Strict';
export const clearSession = () => cookie('',0);
const originOf = request => new URL(request.url).origin;
export function validOrigin(request){
  return new URL(request.url).protocol==='https:' && request.headers.get('Origin')===originOf(request);
}
export async function startSession(request,env,candidate,now=Math.floor(Date.now()/1000)){
  if(!configured(env)||!validOrigin(request)||!isKey(candidate)) return null;
  const key=await keyFor(env);
  // Native MAC verification is constant-time, including wrong-key attempts.
  const expected=await mac(key,'dibamedia login v1');
  const supplied=await crypto.subtle.importKey('raw',unhex(candidate),{name:'HMAC',hash:'SHA-256'},false,['verify']);
  if(!await validMac(supplied,'dibamedia login v1',expected)) return null;
  const payload=(now+TTL)+'.'+hex(crypto.getRandomValues(new Uint8Array(16)));
  const signature=await mac(key,'session:'+originOf(request)+':'+payload);
  return cookie(payload+'.'+signature,TTL);
}
export async function identity(request,env,now=Math.floor(Date.now()/1000)){
  if(!configured(env)||new URL(request.url).protocol!=='https:') return null;
  try{
    const values=(request.headers.get('Cookie')||'').split(';').map(x=>x.trim()).filter(x=>x.startsWith(COOKIE+'='));
    if(values.length!==1) return null;
    const s=values[0].slice(COOKIE.length+1);
    if(!/^\d{1,12}\.[0-9a-f]{32}\.[0-9a-f]{64}$/.test(s)) return null;
    const [expires,nonce,signature]=s.split('.');
    const expiry=Number(expires);
    if(expiry<=now||expiry>now+TTL) return null;
    const key=await keyFor(env);
    const payload=expires+'.'+nonce;
    if(!await validMac(key,'session:'+originOf(request)+':'+payload,signature)) return null;
    return {email:'dibamedia-admin',role:'admin',csrf:await mac(key,'csrf:'+originOf(request)+':'+payload)};
  }catch{return null;}
}
export async function validCsrf(request,env,actor,provided){
  if(!actor||!isKey(provided)||!validOrigin(request)||!configured(env)) return false;
  const key=await keyFor(env);
  // Verify a fixed-length MAC for the CSRF token rather than compare strings.
  return validMac(key,'csrf-check:'+provided,await mac(key,'csrf-check:'+actor.csrf));
}
