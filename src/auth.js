// Access JWT verification; never trust unsigned identity headers.
const decode = s => Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(s.length/4)*4,'=')), c=>c.charCodeAt(0));
const json = s => JSON.parse(new TextDecoder().decode(decode(s)));
export async function identity(request, env) {
  const issuer = env.ACCESS_ISSUER;
  const audience = env.ACCESS_AUD;
  if (!issuer || !audience || !/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer)) return null;
  try {
    const token = request.headers.get('Cf-Access-Jwt-Assertion') || '';
    if (token.length > 16384) return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [h,p,s] = parts;
    const header = json(h), claims = json(p);
    const now = Math.floor(Date.now()/1000);
    if (header.alg !== 'RS256' || typeof header.kid !== 'string' || claims.iss !== issuer ||
      !Array.isArray(claims.aud) || !claims.aud.includes(audience) ||
      !Number.isFinite(claims.exp) || claims.exp <= now ||
      (claims.nbf !== undefined && (!Number.isFinite(claims.nbf) || claims.nbf > now)) ||
      typeof claims.email !== 'string') return null;
    const response = await fetch(issuer+'/cdn-cgi/access/certs', {redirect:'error'});
    if (!response.ok) return null;
    const {keys} = await response.json();
    const jwk = keys.find(k=>k.kid===header.kid && k.kty==='RSA');
    if (!jwk) return null;
    const key = await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
    if (!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,decode(s),new TextEncoder().encode(h+'.'+p))) return null;
    return await env.CMS_DB.prepare('SELECT email, role FROM editors WHERE email = ? AND active = 1').bind(claims.email.toLowerCase()).first();
  } catch { return null; }
}
