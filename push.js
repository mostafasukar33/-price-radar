// الإشعارات (Web Push): RFC 8291 + VAPID، من غير مكتبات، بالـ WebCrypto بتاع الـ Worker
const u8 = a => a instanceof Uint8Array ? a : new Uint8Array(a);
export const b64u = a => btoa(String.fromCharCode(...u8(a))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const ub64u = s => Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - String(s).length % 4) % 4)), c => c.charCodeAt(0));
const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
async function hkdf(salt, ikm, info, len) {
  const k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, len * 8));
}
export async function wpEncrypt(keys, text) {
  const te = new TextEncoder(), ua = ub64u(keys.p256dh), auth = ub64u(keys.auth);
  const eph = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPub = new Uint8Array(await crypto.subtle.exportKey('raw', eph.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', ua, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, eph.privateKey, 256));
  const ikm = await hkdf(auth, ecdh, cat(te.encode('WebPush: info\0'), ua, asPub), 32), salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, te.encode('Content-Encoding: aes128gcm\0'), 16), nonce = await hkdf(salt, ikm, te.encode('Content-Encoding: nonce\0'), 12);
  const k = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, k, cat(te.encode(text), new Uint8Array([2]))));
  const head = new Uint8Array(86); head.set(salt, 0); new DataView(head.buffer).setUint32(16, 4096); head[20] = 65; head.set(asPub, 21);
  return cat(head, ct);
}
// بنبعت لخدمات الإشعارات المعروفة بس (جوجل وأبل وموزيلا ومايكروسوفت)
const PUSH_HOST = /(^|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/;
export const pushOk = (ep, env) => { try { const u = new URL(ep); return u.protocol === 'https:' && PUSH_HOST.test(u.hostname) || !!env.PUSH_TEST && u.hostname === '127.0.0.1'; } catch (e) { return false; } };

// بيبعت رسالة لموبايل واحد. بيرجّع 'ok' أو 'gone' (الاشتراك اتلغى من الموبايل) أو 'fail'
let signKey
export async function pushSend(env, sub, msg) {
  try {
    const te = new TextEncoder();
    signKey ??= await crypto.subtle.importKey('jwk', JSON.parse(env.VAPID_JWK), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
    const h = b64u(te.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' }))), cl = b64u(te.encode(JSON.stringify({ aud: new URL(sub.endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: env.VAPID_SUB })));
    const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, signKey, te.encode(h + '.' + cl));
    // TTL ربع ساعة: لو الموبايل مقفول، تنبيه الصلاة ميوصلش متأخر ساعات
    const r = await fetch(sub.endpoint, { method: 'POST', body: await wpEncrypt(sub.keys, JSON.stringify(msg)), headers: { TTL: '900', Urgency: 'high', 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', Authorization: `vapid t=${h}.${cl}.${b64u(sig)}, k=${env.VAPID_PUB}` } });
    return r.status === 404 || r.status === 410 ? 'gone' : r.ok ? 'ok' : 'fail';
  } catch (e) { return 'fail'; }
}
