// اللفّة بتثبت إنها جاية من الريبو ده بالظبط (فرع main، workflow scan.yml) بتوكن OIDC من GitHub. مفيش سر متخزن في أي حتة
import { ub64u } from './push.js';

let JWKS = null, JWKS_AT = 0;
async function keys(force) {
  if (force || !JWKS || Date.now() - JWKS_AT > 3600e3) {
    const r = await fetch('https://token.actions.githubusercontent.com/.well-known/jwks');
    JWKS = (await r.json()).keys || []; JWKS_AT = Date.now();
  }
  return JWKS;
}
const dec = s => JSON.parse(new TextDecoder().decode(ub64u(s)));

export async function verifyOidc(token, env, workflows = ['scan.yml']) {
  try {
    const [h, p, s] = String(token).split('.');
    const head = dec(h), c = dec(p);
    if (head.alg !== 'RS256') return null;
    let jwk = (await keys()).find(k => k.kid === head.kid) || (await keys(true)).find(k => k.kid === head.kid);
    if (!jwk) return null;
    const key = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, ub64u(s), new TextEncoder().encode(h + '.' + p));
    if (!ok) return null;
    const now = Date.now() / 1000;
    if (c.iss !== 'https://token.actions.githubusercontent.com' || c.aud !== 'price-radar' || c.exp < now || c.nbf > now + 60) return null;
    if (c.repository !== env.REPO || c.ref !== 'refs/heads/main') return null;
    if (!workflows.some(w => String(c.workflow_ref || '').startsWith(`${env.REPO}/.github/workflows/${w}@refs/heads/main`))) return null;
    return c;
  } catch (e) { return null; }
}
