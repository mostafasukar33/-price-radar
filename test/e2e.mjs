// تجربة كاملة للـ Worker على الجهاز (wrangler dev): لفّات على 7 أيام، حكم، إشعارات حقيقية متشفرة بنفكها ونتأكد منها.
// التشغيل: node test/e2e.mjs   (لو عاوز تسيب السيرفر شغال للتصوير: KEEP=1)
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 8799, PUSH_PORT = 8798, GH_PORT = 8796, BASE = `http://127.0.0.1:${PORT}`;
const APP_KEY = 'test-app-key-123', RUN_SECRET = 'test-run-secret', GUEST_KEY = 'test-guest-key-456';
const subtle = crypto.subtle;
const b64u = a => Buffer.from(a).toString('base64url');

// مفاتيح VAPID ومفاتيح "الموبايل" الوهمي
const vapid = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const VAPID_PUB = b64u(await subtle.exportKey('raw', vapid.publicKey));
const ua = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
const uaPub = new Uint8Array(await subtle.exportKey('raw', ua.publicKey));
const auth = crypto.getRandomValues(new Uint8Array(16));
writeFileSync(join(ROOT, 'worker/.dev.vars'), `APP_KEY=${APP_KEY}\nGUEST_KEY=${GUEST_KEY}\nRUN_SECRET=${RUN_SECRET}\nPUSH_TEST=1\nGH_API=http://127.0.0.1:${GH_PORT}\nVAPID_JWK=${JSON.stringify(await subtle.exportKey('jwk', vapid.privateKey))}\n`);

// سيرفر الإشعارات الوهمي: بيفك التشفير (RFC 8291) ويتأكد من توقيع VAPID
const got = [];
async function hkdf(salt, ikm, info, len) { const k = await subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']); return new Uint8Array(await subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, len * 8)); }
const cat = (...a) => Buffer.concat(a.map(x => Buffer.from(x)));
async function decrypt(body) {
  const salt = body.subarray(0, 16), idlen = body[20], asPub = body.subarray(21, 21 + idlen), ct = body.subarray(21 + idlen);
  const asKey = await subtle.importKey('raw', asPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ecdh = new Uint8Array(await subtle.deriveBits({ name: 'ECDH', public: asKey }, ua.privateKey, 256));
  const te = new TextEncoder();
  const ikm = await hkdf(auth, ecdh, cat(te.encode('WebPush: info\0'), uaPub, asPub), 32);
  const cek = await hkdf(salt, ikm, te.encode('Content-Encoding: aes128gcm\0'), 16), nonce = await hkdf(salt, ikm, te.encode('Content-Encoding: nonce\0'), 12);
  const k = await subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']);
  const pt = new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: nonce }, k, ct));
  assert.equal(pt[pt.length - 1], 2);
  return JSON.parse(new TextDecoder().decode(pt.subarray(0, -1)));
}
const pushServer = createServer((req, res) => {
  const chunks = []; req.on('data', c => chunks.push(c)); req.on('end', async () => {
    try {
      const m = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(req.headers.authorization || '');
      assert.ok(m, 'VAPID header'); assert.equal(m[4], VAPID_PUB);
      const ok = await subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, vapid.publicKey, Buffer.from(m[3], 'base64url'), new TextEncoder().encode(m[1] + '.' + m[2]));
      assert.ok(ok, 'VAPID signature');
      assert.equal(req.headers['content-encoding'], 'aes128gcm');
      got.push(await decrypt(Buffer.concat(chunks)));
      res.writeHead(201).end();
    } catch (e) { console.error('push server:', e.message); res.writeHead(400).end(); }
  });
}).listen(PUSH_PORT);

// GitHub وهمي: بيقبل مفتاح واحد بس، وبيسجّل طلبات تشغيل اللفّة
const GOOD_TOKEN = 'github_pat_' + 'A'.repeat(30), dispatches = [];
const ghServer = createServer((req, res) => {
  const chunks = []; req.on('data', c => chunks.push(c)); req.on('end', () => {
    const okTok = req.headers.authorization === 'Bearer ' + GOOD_TOKEN && req.headers['user-agent'] === 'price-radar';
    if (!okTok) return res.writeHead(401).end('{}');
    if (req.method === 'GET' && req.url === '/repos/mostafasukar33/-price-radar/actions/workflows/scan.yml') return res.writeHead(200).end('{"state":"active"}');
    if (req.method === 'POST' && req.url === '/repos/mostafasukar33/-price-radar/actions/workflows/scan.yml/dispatches') { dispatches.push(JSON.parse(Buffer.concat(chunks).toString())); return res.writeHead(204).end(); }
    res.writeHead(404).end('{}');
  });
}).listen(GH_PORT);

// الـ Worker
const persist = mkdtempSync(join(tmpdir(), 'radar-'));
const wr = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--ip', '127.0.0.1', '--persist-to', persist, '--var', `VAPID_PUB:${VAPID_PUB}`, '--show-interactive-dev-session=false'], { cwd: join(ROOT, 'worker'), detached: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, CLOUDFLARE_API_TOKEN: '', WRANGLER_SEND_METRICS: 'false' } });
let wlog = ''; wr.stdout.on('data', d => wlog += d); wr.stderr.on('data', d => wlog += d);
// بنقفل السيرفر بكل اللي تحته (من غير كده بيفضل شغال ويرد على التجربة الجاية بالكود القديم)
const stop = () => { try { process.kill(-wr.pid, 'SIGTERM'); } catch (e) { try { wr.kill('SIGTERM'); } catch (e2) {} } pushServer.close(); ghServer.close(); };
process.on('exit', stop);
for (let i = 0; ; i++) {
  try { const r = await fetch(BASE + '/'); if (r.ok) break; } catch (e) {}
  if (i > 120) { console.log(wlog); throw new Error('wrangler dev مقامش'); }
  await new Promise(r => setTimeout(r, 500));
}

const run = (path, body) => fetch(BASE + path, { method: body ? 'POST' : 'GET', headers: { Authorization: 'Secret ' + RUN_SECRET, 'content-type': 'application/json' }, body: body && JSON.stringify(body) }).then(r => r.json());
const app = (path, body, key = APP_KEY) => fetch(BASE + path + (path.includes('?') ? '&' : '?') + 'k=' + key, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) }).then(async r => ({ status: r.status, ...(await r.json()) }));
const step = (name, fn) => fn().then(() => console.log('✔', name), e => { console.log('✘', name, '\n', e); console.log(wlog.slice(-3000)); stop(); process.exit(1); });

// الأمان
await step('من غير مفتاح مفيش بيانات، واللفّة من غير إثبات مرفوضة', async () => {
  assert.equal((await app('/api/app', null, 'wrong')).status, 401);
  const r = await fetch(BASE + '/api/run/plan', { headers: { Authorization: 'Bearer abc.def.ghi' } });
  assert.equal(r.status, 401);
  const m = await (await fetch(BASE + '/manifest.webmanifest?k=' + APP_KEY)).json();
  assert.equal(m.start_url, '/?k=' + APP_KEY);
  assert.equal((await (await fetch(BASE + '/manifest.webmanifest?k=wrong')).json()).start_url, '/');
});

await step('الخطة بتلف على الأقسام (كمبيوتر البيت 4 أقسام كل لفّة) وكلماتك', async () => {
  const p1 = await run('/api/run/plan?sites=amazon,noon,jumia,btech,carrefour'), p2 = await run('/api/run/plan');
  assert.deepEqual(p1.jobs.map(j => j.cat), ['phones', 'laptops', 'audio', 'kitchen']);
  assert.deepEqual(p2.jobs.map(j => j.cat), ['grocery', 'appliances', 'tv', 'beauty']);
  assert.deepEqual(p1.sites, ['amazon', 'noon', 'jumia', 'btech', 'carrefour']);   // كمبيوتر البيت: كل المواقع (جوميا للبيت بس)
  assert.deepEqual(p2.sites, ['amazon', 'noon']);   // لفّة بكود قديم (مبتقولش بتعرف تقرا إيه): أمازون ونون بس
  const s = (await app('/api/app')).settings;
  assert.deepEqual(s.sites, { amazon: true, noon: true, jumia: true, btech: true, carrefour: true });
  // موقع قديم مش في القايمة بيتشال، والمواقع الجديدة اللي مش متخزنة بتبدأ شغالة
  assert.deepEqual((await app('/api/settings', { ...s, sites: { amazon: true, noon: true, souq: true } })).settings.sites, { amazon: true, noon: true, jumia: true, btech: true, carrefour: true });
  // باقي التجربة على أمازون ونون بس
  s.sites.jumia = false; s.sites.btech = false; s.sites.carrefour = false;
  s.want = ['ps5']; s.cats.laptops.on = false; s.cats.kitchen.on = false; s.sites.noon = false;
  assert.equal((await app('/api/settings', s)).ok, true);
  const p3 = await run('/api/run/plan');
  assert.deepEqual(p3.jobs, [{ cat: 'home', q: 'مفرش سرير' }, { cat: 'kids', q: 'العاب اطفال' }, { cat: 'sports', q: 'مشاية كهربائية' }, { cat: 'phones', q: 'ايفون' }, { cat: 'want', q: 'ps5' }]);   // 11 قسم شغال، والدور واقف عند رقم 8، والموبايلات تاني كلمة
  assert.deepEqual(p3.sites, ['amazon']);
  s.want = []; s.cats.laptops.on = true; s.cats.kitchen.on = true; s.sites.noon = true;
  await app('/api/settings', s);
});

await step('الاشتراك في الإشعارات بيبعت إشعار تجربة', async () => {
  const r = await app('/api/subscribe', { sub: { endpoint: `http://127.0.0.1:${PUSH_PORT}/push/abc`, keys: { p256dh: b64u(uaPub), auth: b64u(auth) } } });
  assert.equal(r.sent, 1);
  assert.equal(got.at(-1).title, '📡 رادار العروض شغال');
  assert.ok(got.at(-1).url.endsWith('/?k=' + APP_KEY));
});

await step('لينك الضيف: بيشوف العروض ويفعّل الإشعارات على موبايله بس، ومفتاح صاحب الأداة ميوصلوش', async () => {
  const A = await app('/api/app'), G = await app('/api/app', null, GUEST_KEY);
  assert.equal(A.share, BASE + '/?k=' + GUEST_KEY);
  assert.equal(G.ok, true); assert.equal(G.guest, true); assert.equal(G.readOnly, true); assert.equal(G.share, null);
  assert.equal(JSON.stringify(G).includes(APP_KEY), false);
  assert.equal((await fetch(BASE + '/manifest.webmanifest?k=' + GUEST_KEY).then(r => r.json())).start_url, '/?k=' + GUEST_KEY);
  for (const p of ['/api/settings', '/api/watch', '/api/alarm', '/api/watch/delete']) assert.equal((await app(p, {}, GUEST_KEY)).status, 403);
  const ep = `http://127.0.0.1:${PUSH_PORT}/push/guest`, n = got.length;
  const r = await app('/api/subscribe', { sub: { endpoint: ep, keys: { p256dh: b64u(uaPub), auth: b64u(auth) } } }, GUEST_KEY);
  assert.equal(r.sent, 1); assert.equal(got.length, n + 1);
  assert.ok(got.at(-1).url.endsWith('/?k=' + GUEST_KEY));
  // تجربة الضيف بتروح لموبايله هو بس، ومن غير endpoint مرفوضة
  assert.equal((await app('/api/test-push', { endpoint: ep }, GUEST_KEY)).sent, 1);
  assert.equal((await app('/api/test-push', {}, GUEST_KEY)).status, 403);
  assert.equal(got.length, n + 2);
  // تجربة صاحب الأداة بتروح للاتنين، كل واحد بمفتاحه
  assert.equal((await app('/api/test-push', {})).sent, 2);
  assert.deepEqual(got.slice(-2).map(m => m.url.split('?k=')[1]).sort(), [GUEST_KEY, APP_KEY].sort());
  assert.equal((await app('/api/unsubscribe', { endpoint: ep }, GUEST_KEY)).ok, true);
  assert.equal((await app('/api/test-push', {})).sent, 1);
});

// لفّات على أيام (الساعة 12 الضهر بتوقيت القاهرة = 10 UTC)
const DAY0 = Date.UTC(2026, 10, 20, 10, 0);
const at = (day, hourCairo = 12, min = 0) => DAY0 + day * 864e5 + (hourCairo - 12) * 3600e3 + min * 60e3;
const O = (pid, site, title, price, extra = {}) => ({ pid, site, cat: 'audio', q: 'سماعات سوني', title, url: `https://www.${site === 'amazon' ? 'amazon.eg/dp/' + pid.split(':')[1] : 'noon.com/egypt-ar/x/' + pid.split(':')[1] + '/p/'}`, image: 'https://m.media-amazon.com/images/I/61+btxzpfDL._AC_SL1500_.jpg', price, was: null, rating: 4.6, count: 1200, inStock: true, trusted: null, ...extra });
const report = (now, obs, extra = {}) => run('/api/run/report', { now, startedAt: now - 90e3, finishedAt: now, jobs: [{ cat: 'audio', q: 'سماعات سوني' }], status: { amazon: { ok: true, pages: 1, items: obs.length }, noon: { ok: true, pages: 1, items: 1 }, jumia: { ok: false, pages: 0, items: 0, reason: 'الموقع منع (HTTP 403)' } }, obs, watch: [], ...extra });

await step('5 أيام أسعار عادية: مفيش لقطات ولا إشعارات (نون بس ✅ لأنه أرخص موقع لنفس السماعة)، وإشعار «اتحدّثت» مرة واحدة', async () => {
  const s0 = (await app('/api/app')).settings; s0.notify.digest = false; await app('/api/settings', s0);   // إشعار الصبح ليه تجربة لوحده
  const n0 = got.length;
  for (let d = 0; d < 5; d++) {
    const r = await report(at(d), [
      O('amazon:B0XM5', 'amazon', 'Sony WH-1000XM5 Wireless Noise Cancelling Headphones, Black', 15000),
      O('noon:N0XM5', 'noon', 'سماعة سوني WH-1000XM5 لاسلكية', 14500),
      O('amazon:B0JBL', 'amazon', 'JBL Tune 520BT Wireless On-Ear Headphones', 2000),
      O('amazon:B0ANK', 'amazon', 'Anker Soundcore Q20i A3004 Headphones', 3000),
    ]);
    assert.deepEqual({ hot: r.hot, good: r.good, ign: r.ign }, { hot: 0, good: 1, ign: 0 }, 'يوم ' + d + ': ' + JSON.stringify(r));
  }
  assert.deepEqual(got.slice(n0).map(m => m.title), ['🆕 رادار العروض اتحدّث']);
  assert.ok(got.at(-1).url.endsWith('/?k=' + APP_KEY));
});

let watchId;
await step('اليوم السادس: 🔥 لقطة + خصم وهمي + عادي + مقارنة بين المواقع + كلمة متطنّشة', async () => {
  const w = await app('/api/watch', { url: 'https://www.amazon.eg/-/en/Sony-WH-1000XM5/dp/B0XM5AAAAA?ref=x', target: 12500 });
  assert.equal(w.ok, true); watchId = w.watch[0].id; assert.equal(w.watch[0].url, 'https://www.amazon.eg/dp/B0XM5AAAAA');
  assert.equal((await app('/api/watch', { url: 'https://example.com/p', target: 5 })).ok, false);
  const n0 = got.length;
  const r = await report(at(5), [
    O('amazon:B0XM5', 'amazon', 'Sony WH-1000XM5 Wireless Noise Cancelling Headphones, Black', 12000, { was: 18000, trusted: true }),   // 20% تحت المتوسط 15000
    O('noon:N0XM5', 'noon', 'سماعة سوني WH-1000XM5 لاسلكية', 14500),
    O('amazon:B0JBL', 'amazon', 'JBL Tune 520BT Wireless On-Ear Headphones', 2000, { was: 3500 }),     // خصم وهمي
    O('amazon:B0ANK', 'amazon', 'Anker Soundcore Q20i A3004 Headphones', 2850),                         // 5% بس
    O('noon:NHW1', 'noon', 'Huawei Watch FIT 3 Smart Watch 55020CDY', 4000, { trusted: true }),          // جديد وأرخص من أمازون بـ 13%
    O('amazon:B0HW1', 'amazon', 'هواوي ساعة ذكية Watch FIT 3 55020CDY', 4600),
    O('jumia:JOLD1', 'jumia', 'منتج قديم من جوميا', 100, { was: 900 }),                                  // موقع اتشال: بيتطنّش خالص
    O('amazon:B0CASE', 'amazon', 'جراب سماعة ايربودز سيليكون', 150, { was: 400 }),
  ], { watch: [{ id: watchId, ok: true, price: 12000, title: 'Sony WH-1000XM5', image: '', inStock: true }] });
  assert.deepEqual({ hot: r.hot, good: r.good, ign: r.ign }, { hot: 2, good: 0, ign: 2 });
  const A = await app('/api/app');
  const xm5 = A.items.find(i => i.pid === 'amazon:B0XM5');
  assert.equal(xm5.v, 'hot');
  assert.deepEqual(xm5.why, ['✔ أرخص سعر من 5 أيام', '✔ أقل من متوسط الشهر (15,000 ج) بـ 20%', '✔ أرخص من نون بـ 2,500 ج', '✔ بايع موثوق (أمازون نفسه) ⭐4.6', '⚠ الخصم اللي الموقع كاتبه (33%) مبالغ فيه والحقيقي 20%']);
  assert.equal(A.items.find(i => i.pid === 'noon:NHW1').v, 'hot');
  assert.ok(A.items.find(i => i.pid === 'noon:NHW1').why.includes('📊 لسه بنجمع سعره'));
  assert.match(A.items.find(i => i.pid === 'amazon:B0JBL').reason, /^خصم وهمي: السعر المشطوب 3,500 ج وعمرنا ما شفناه أعلى من 2,000 ج/);
  assert.equal(A.items.find(i => i.pid === 'amazon:B0CASE').reason, 'فيه كلمة متطنّشة: «جراب»');
  assert.equal(A.items.find(i => i.pid === 'amazon:B0ANK'), undefined);
  assert.deepEqual(A.stats, { hot: 2, good: 0, ign: 2 });
  assert.equal(A.watch[0].price, 12000);
  // 3 إشعارات: لقطتين + المنتج اللي بتتابعه
  const L = got.slice(n0);
  assert.equal(L.length, 3, JSON.stringify(L));
  assert.equal(L[0].title, '🔥 لقطة — تستاهل');
  assert.match(L[0].body, /^Sony WH-1000XM5[^\n]*\n12,000 ج بدل 18,000 — أمازون\n✔ أرخص سعر من 5 أيام$/);
  assert.equal(L[0].url, 'https://www.amazon.eg/dp/B0XM5');
  assert.equal(L[2].title, '👁 وصل للسعر اللي عاوزه');
});

await step('نفس اللفّة تاني: مفيش إشعار مكرر على نفس المنتج', async () => {
  const n0 = got.length;
  await report(at(5, 12, 30), [O('amazon:B0XM5', 'amazon', 'Sony WH-1000XM5 Wireless Noise Cancelling Headphones, Black', 12000, { was: 18000 })], { watch: [{ id: watchId, ok: true, price: 12000 }] });
  assert.equal(got.length, n0);
});

await step('ساعات الهدوء: نزل أكتر الساعة 2 بالليل → يتجمع ويوصل الصبح', async () => {
  const n0 = got.length;
  const r = await report(at(6, 2), [O('amazon:B0XM5', 'amazon', 'Sony WH-1000XM5 Wireless Noise Cancelling Headphones, Black', 11500, { was: 18000 })]);
  assert.equal(r.queued, 1); assert.equal(got.length, n0);
  await report(at(6, 9), [O('amazon:B0XM5', 'amazon', 'Sony WH-1000XM5 Wireless Noise Cancelling Headphones, Black', 11500, { was: 18000 })]);
  assert.equal(got.length, n0 + 1);
  assert.equal(got.at(-1).title, '☀️ صباح الخير — اتجمعلك 1 عرض بالليل');
  assert.match(got.at(-1).body, /^• Sony WH-1000XM5/);
});

await step('حالة المواقع وآخر لفّة بتظهر في الأداة (وموقع مش في القايمة مبيظهرش خالص)', async () => {
  await report(at(6, 10), [], { status: { amazon: { ok: true, pages: 2, items: 60 }, noon: { ok: false, pages: 0, items: 0, reason: 'الموقع مردّش خالص' }, souq: { ok: false, reason: 'x' } } });
  const A = await app('/api/app');
  assert.equal(A.sites.noon.ok, false);
  assert.equal(A.sites.noon.reason, 'الموقع مردّش خالص');
  assert.ok(A.sites.noon.lastOk > 0);
  assert.equal(A.sites.amazon.ok, true);
  assert.equal(A.sites.souq, undefined);
  assert.ok(A.items.every(i => i.site !== 'souq'));
  // منع مرتين ورا بعض → نون بيرتاح ساعة (منطلبش منه حاجة)، وبعدين بنرجعله لوحدنا
  assert.deepEqual((await run('/api/run/plan?now=' + at(6, 10, 20))).sites, ['amazon', 'noon']);
  await report(at(6, 10, 30), [], { status: { amazon: { ok: true, pages: 2, items: 60 }, noon: { ok: false, pages: 0, items: 0, reason: 'الموقع منع (HTTP 503)' } } });
  assert.deepEqual((await run('/api/run/plan?now=' + at(6, 11))).sites, ['amazon']);
  assert.equal((await (await fetch(BASE + '/api/app?k=' + APP_KEY + '&now=' + at(6, 11))).json()).sites.noon.reason, 'الموقع منع (HTTP 503) — بنسيبه يرتاح لحد الساعة 11:30 الصبح ونرجعله لوحدنا');
  assert.deepEqual((await run('/api/run/plan?now=' + at(6, 11, 31))).sites, ['amazon', 'noon']);
  await report(at(6, 11, 40), [], { status: { amazon: { ok: true, pages: 2, items: 60 }, noon: { ok: false, pages: 0, items: 0, reason: 'الموقع منع (HTTP 503)' } } });
  assert.deepEqual((await run('/api/run/plan?now=' + at(6, 13))).sites, ['amazon']);          // المرة التالتة: ساعتين
  assert.deepEqual((await run('/api/run/plan?now=' + at(6, 13, 41))).sites, ['amazon', 'noon']);
  await report(at(6, 13, 50), [], { status: { amazon: { ok: true, pages: 2, items: 60 }, noon: { ok: true, pages: 2, items: 60 } } });
  assert.equal((await app('/api/app')).sites.noon.fails, 0);
  assert.ok(A.lastRun.at > 0);
  assert.ok(A.tracked >= 7);
});

await step('صفحة اترفضت من كذا صفحة: الموقع شغال مش مقفول، والصورة الفاضية بتتشال، والعرض فيه المتوسط وسعر الموقع التاني', async () => {
  const PH = 'https://f.nooncdn.com/s/app/com/noon/images/media-placeholder.svg';
  await report(at(6, 14), [O('amazon:B0XM5', 'amazon', 'Sony WH-1000XM5 Wireless Noise Cancelling Headphones, Black', 11500, { was: 18000, image: PH })],
    { status: { amazon: { ok: false, pages: 2, items: 60, missed: 1, reason: 'الموقع طلب يتأكد إننا مش روبوت (مبنحاولش نعدّيها)' }, noon: { ok: true, pages: 3, items: 90 } } });
  const A = await app('/api/app');
  assert.equal(A.sites.amazon.ok, true); assert.equal(A.sites.amazon.fails, 0); assert.equal(A.sites.amazon.missed, 1);
  const it = A.items.find(i => i.pid === 'amazon:B0XM5');
  assert.equal(it.image, 'https://m.media-amazon.com/images/I/61+btxzpfDL._AC_SL1500_.jpg');   // الصورة الفاضية متخدتش، وفضلت الصورة اللي قبلها
  assert.equal(it.avg, 14500); assert.equal(it.low, 12000);
  assert.deepEqual(it.other, { s: 'noon', p: 14500 });
});

await step('لابتوبين مختلفين مكتوب فيهم نفس دقة الشاشة (1920X1080) مش نفس الموديل: مفيش لقطة غلط', async () => {
  const r = await report(at(6, 15), [
    O('noon:NDELL1', 'noon', 'ديل لابتوب فوسترو 3530 بشاشة 15.6 بوصة بدقة Full HD (1920X1080)، 512 جيجا SSD', 30000, { cat: 'laptops', trusted: true }),
    O('amazon:BDELL2', 'amazon', 'Dell Latitude 3450 Laptop 14 inch FHD 1920x1080 Core Ultra 5 512GB SSD Win11', 80000, { cat: 'laptops' }),
  ]);
  assert.deepEqual({ hot: r.hot, good: r.good }, { hot: 0, good: 0 });
  assert.equal((await app('/api/app')).items.find(i => i.pid === 'noon:NDELL1'), undefined);
});

await step('الإعدادات: قفل أمازون بيخفي عروضه على طول، والكلمات بتتحفظ', async () => {
  const s = (await app('/api/app')).settings;
  s.sites.amazon = false; s.ban.push('ساعة');
  const r = await app('/api/settings', s);
  assert.equal(r.ok, true); assert.ok(r.settings.ban.includes('ساعة'));
  const A = await app('/api/app');
  assert.ok(A.items.every(i => i.site !== 'amazon'));
  s.sites.amazon = true; s.ban = s.ban.filter(w => w !== 'ساعة'); await app('/api/settings', s);
});

await step('طلب الصفحات من السيرفر: باللفّة بس، وللمواقع اللي بنقرا منها بس', async () => {
  const page = (u, a = 'Secret ' + RUN_SECRET) => fetch(BASE + '/api/run/page?u=' + encodeURIComponent(u), { headers: { Authorization: a } });
  assert.equal((await page('https://www.amazon.eg/s?k=x', 'Secret wrong')).status, 401);
  assert.equal((await page('https://www.amazon.eg/s?k=x', 'Bearer a.b.c')).status, 401);
  for (const u of ['https://example.com/', 'https://www.souq.com/eg-ar/x', 'https://jumia.com.eg.evil.com/', 'http://www.amazon.eg/s?k=x', 'https://amazon.eg.evil.com/', 'nonsense'])
    assert.equal((await page(u)).status, 400, u);
});

await step('المنبّه: مفتاح GitHub بيتحفظ ومبيرجعش، واللينك بيشغّل لفّة بس لو جه ميعادها', async () => {
  let A = await app('/api/app');
  assert.equal(A.alarm.on, false); assert.equal(A.alarm.url, null);
  assert.match(A.alarm.tokenUrl, /^https:\/\/github\.com\/settings\/personal-access-tokens\/new\?.*target_name=mostafasukar33.*actions=write/);
  assert.match((await app('/api/alarm', { token: 'hello' })).error, /مش شكل مفتاح GitHub/);
  assert.equal((await app('/api/alarm', { token: 'github_pat_' + 'B'.repeat(30) })).error, 'مفتاح GitHub مش شغال (يمكن خلص أو اتمسح)');
  assert.equal(dispatches.length, 0);
  const r = await app('/api/alarm', { token: GOOD_TOKEN });
  assert.equal(r.ok, true); assert.equal(r.first.dispatched, true);   // آخر لفّة في التجربة قديمة → بدأت لفّة على طول
  assert.deepEqual(dispatches, [{ ref: 'main' }]);
  assert.match(r.alarm.url, /^http:\/\/127\.0\.0\.1:8799\/api\/tick\?t=[0-9a-f]{32}$/);
  A = await app('/api/app');
  assert.ok(!JSON.stringify(A).includes(GOOD_TOKEN), 'المفتاح مبيرجعش للشاشة');
  assert.equal(A.alarm.last.ok, true);
  const tick = t => fetch(BASE + '/api/tick?t=' + t);
  assert.equal((await tick('wrong')).status, 401);
  const t1 = await (await tick(r.alarm.url.split('t=')[1])).json();
  assert.equal(t1.skip, 'فيه لفّة لسه بادية');   // لسه طالبين لفّة من ثواني
  assert.deepEqual(await run('/api/run/plan?check=1'), { skip: true, reason: 'فيه لفّة لسه بادية' });   // وجدول GitHub كمان ميشغّلش لفّة تانية
  assert.equal(dispatches.length, 1);
  assert.ok((await app('/api/app')).alarm.tickAt > 0);
  // لفّة خلصت وبعتت نتيجتها (التجربة بتبعت زي كمبيوتر البيت) → المنبّه مبيشغّلش لفّة تانية
  await run('/api/run/report', { startedAt: Date.now() - 60e3, finishedAt: Date.now(), jobs: [], status: {}, obs: [], watch: [] });
  assert.equal((await (await tick(r.alarm.url.split('t=')[1])).json()).skip, 'كمبيوتر البيت شغال');
  assert.equal(dispatches.length, 1);
  // نفس اللينك بيفضل لو المفتاح اتغيّر، وبيقف لو المفتاح اتشال
  assert.equal((await app('/api/alarm', { token: GOOD_TOKEN })).alarm.url, r.alarm.url);
  assert.equal((await app('/api/alarm/delete', {})).alarm.on, false);
  assert.equal((await tick(r.alarm.url.split('t=')[1])).status, 401);
});

// ---------- الجديد: الدرجة، الموبايلات بالاسم، الرسمة، سعر الكيلو، التتبع بالاسم، الذوق، إشعار الصبح، التنبيهات ----------
const P = (pid, site, title, price, extra = {}) => O(pid, site, title, price, { cat: 'phones', q: 'موبايل سامسونج جالاكسي', trusted: true, ...extra });
const phones = [
  P('amazon:BA55', 'amazon', 'Samsung Galaxy A55 5G, 8GB RAM, 256GB, Awesome Navy', 20000),
  P('noon:NA55', 'noon', 'سامسونج جالاكسي A55 5G رام 8 جيجا 256 جيجا، كحلي', 17500),
  P('amazon:BA35', 'amazon', 'Samsung Galaxy A35 5G 8GB RAM 256GB', 15000),
  P('noon:NA35', 'noon', 'سامسونج جالاكسي A35 5G رام 8 جيجا 256 جيجا', 13000),
  P('amazon:BA25', 'amazon', 'Samsung Galaxy A25 5G 8GB RAM 256GB', 11000),
  P('noon:NA25', 'noon', 'سامسونج جالاكسي A25 5G رام 8 جيجا 256 جيجا', 9800),
  P('amazon:BA16', 'amazon', 'Samsung Galaxy A16 5G 256GB', 15000),   // أغلى من نون بأكتر من 60%: غالباً موبايل تاني، مفيش مقارنة
  P('noon:NA16', 'noon', 'سامسونج جالاكسي A16 5G 256 جيجا', 8000),
];
const phoneJobs = { jobs: [{ cat: 'phones', q: 'موبايل سامسونج جالاكسي' }] };

await step('الموبايلات بالاسم بين المواقع (من غير كود موديل)، والدرجة من 10، والرسمة', async () => {
  const n0 = got.length;
  await report(at(7, 12), phones, phoneJobs);
  const r = await report(at(8, 12), phones.map(o => ({ ...o })), phoneJobs);
  const A = await app('/api/app');
  const a55 = A.items.find(i => i.pid === 'noon:NA55');
  assert.equal(a55.v, 'hot');                                          // أرخص من أمازون بـ 12.5% والبايع موثوق
  assert.ok(a55.why.includes('✔ أرخص من أمازون بـ 2,500 ج'));
  assert.deepEqual(a55.others, [{ s: 'amazon', p: 20000, u: 'https://www.amazon.eg/dp/BA55' }]);
  assert.equal(a55.score, 5);                                          // 1 + أرخص بـ 12.5% (0.5 + 2.08) + موثوق (1) + تقييم (0.5) = 5.08 → 5
  assert.equal(A.items.find(i => i.pid === 'noon:NA16'), undefined);   // A16 بـ 8000 قصاد 15000: مش نفس الموبايل
  assert.equal(r.hot, 3);
  assert.ok(got.slice(n0).some(m => m.title === '🔥 3 عروض جديدة' || m.title === '🔥 لقطة — تستاهل'));
  // الرسمة: أقل سعر في كل يوم
  const I = await app('/api/item?pid=noon%3ANA55&now=' + at(8, 12));
  assert.equal(I.ok, true); assert.deepEqual(I.h.map(x => x[1]), [17500, 17500]); assert.equal(I.today - I.h[0][0], 1);
  assert.equal((await app('/api/item?pid=noon%3ANA55', null, GUEST_KEY)).ok, true);   // الضيف بيشوف الرسمة
  assert.equal((await app('/api/item?pid=nothing')).ok, false);
});

await step('سعر الكيلو واللتر: أرخص لتر في «زيت طعام» بجد', async () => {
  const G = (pid, title, price) => O(pid, 'noon', title, price, { cat: 'grocery', q: 'زيت طعام' });
  await report(at(8, 12, 5), [G('noon:Z1', 'زيت عباد الشمس 1.6 لتر', 160), G('noon:Z2', 'زيت كريستال 2.2 لتر', 200), G('noon:Z3', 'زيت عافية 800 مل', 100), G('noon:Z4', 'زيت ذرة', 70)], { jobs: [{ cat: 'grocery', q: 'زيت طعام' }] });
  const U = (await app('/api/app')).units.find(g => g.q === 'زيت طعام');
  assert.equal(U.k, 'l'); assert.equal(U.n, 3);
  assert.deepEqual(U.list.map(x => [x.pid, x.up]), [['noon:Z2', 91], ['noon:Z1', 100], ['noon:Z3', 125]]);
});

let qid;
await step('تتبع بالاسم: بندوّر عليه في كل لفّة وبيجي إشعار أول ما يوصل للسعر', async () => {
  assert.equal((await app('/api/watch', { q: ' ', target: 5 })).ok, false);
  const w = await app('/api/watch', { q: 'جالاكسي A55', target: 18000 });
  assert.equal(w.ok, true); qid = w.watch.find(x => x.q).id;
  const p = await run('/api/run/plan?sites=amazon,noon,jumia,btech,carrefour');
  assert.ok(p.jobs.some(j => j.cat === 'want' && j.q === 'جالاكسي A55'));
  assert.ok(p.watch.every(x => x.url));                                 // المتابعة بالاسم مبتتطلبش كصفحة منتج
  const n0 = got.length;
  await report(at(8, 13), [
    O('noon:NA55', 'noon', 'سامسونج جالاكسي A55 5G رام 8 جيجا 256 جيجا، كحلي', 17500, { cat: 'want', q: 'جالاكسي A55', trusted: true }),
    O('noon:CASE', 'noon', 'جراب سامسونج جالاكسي A55 شفاف', 150, { cat: 'want', q: 'جالاكسي A55' }),
  ], { jobs: [{ cat: 'want', q: 'جالاكسي A55' }] });
  const x = (await app('/api/app')).watch.find(y => y.id === qid);
  assert.deepEqual([x.price, x.site, x.n], [17500, 'noon', 1]);         // الجراب مش محسوب
  assert.ok(got.slice(n0).some(m => m.title === '👁 لقينا «جالاكسي A55» بالسعر اللي عاوزه'));
  const n1 = got.length;
  await report(at(8, 14), [O('noon:NA55', 'noon', 'سامسونج جالاكسي A55 5G رام 8 جيجا 256 جيجا، كحلي', 17500, { cat: 'want', q: 'جالاكسي A55', trusted: true })], { jobs: [{ cat: 'want', q: 'جالاكسي A55' }] });
  assert.equal(got.slice(n1).filter(m => m.title.startsWith('👁')).length, 0);   // مفيش إشعار مكرر
  assert.equal((await app('/api/watch/delete', { id: qid })).ok, true);
});

await step('ذوقك: «مش مهتم» بيخفي المنتج، وكل 3 من نفس القسم بينزّلوا درجته', async () => {
  assert.equal((await app('/api/taste', { pid: 'noon:NA55', act: 'hide' }, GUEST_KEY)).status, 403);
  for (const pid of ['noon:NA55', 'noon:NA35', 'noon:NA25']) { const h = await app('/api/taste', { pid, act: 'hide' }); assert.equal(h.ok, true, pid + ' ' + JSON.stringify(h)); }
  let A = await app('/api/app');
  assert.deepEqual(A.taste, { hidden: 3, adj: { phones: -1 } });
  assert.deepEqual(A.items.find(i => i.pid === 'noon:NA55') && [A.items.find(i => i.pid === 'noon:NA55').v, A.items.find(i => i.pid === 'noon:NA55').reason], ['ign', 'انت طنّشته']);
  // لفّة جديدة: المتطنّش بيفضل متطنّش ومبيجيش عليه إشعار
  const n0 = got.length;
  await report(at(8, 15), phones.map(o => o.site === 'noon' ? { ...o, price: o.price - 300 } : o), phoneJobs);
  assert.equal(got.slice(n0).filter(m => /A55|A35|A25|عروض جديدة|لقطة/.test(m.title + m.body)).length, 0);
  assert.equal((await app('/api/taste', { pid: 'noon:NA25', act: 'unhide' })).taste.adj.phones, undefined);   // 2 بس = مفيش تقليل
  A = await app('/api/app');
  const a25 = A.items.find(i => i.pid === 'noon:NA25');
  assert.equal(a25.v, 'hot'); assert.equal(a25.sc, a25.score);
  assert.deepEqual((await app('/api/taste', { act: 'reset' })).taste, { hidden: 0, adj: {} });
});

await step('☀️ إشعار الصبح: أحسن 5 عروض مرة واحدة في اليوم (الساعة 9 أو بعدها)', async () => {
  const s = (await app('/api/app')).settings; s.notify.digest = true; await app('/api/settings', s);
  let n0 = got.length;
  await report(at(9, 8, 30), phones, phoneJobs);
  assert.equal(got.slice(n0).filter(m => m.title.startsWith('☀️ أحسن')).length, 0);   // لسه قبل 9
  await report(at(9, 9, 10), phones, phoneJobs);
  const d = got.slice(n0).filter(m => m.title.startsWith('☀️ أحسن'));
  assert.equal(d.length, 1); assert.match(d[0].body, /• .+ — [\d,]+ ج \([\d.]+\/10\)/); assert.ok(d[0].url.endsWith('/?k=' + APP_KEY));
  n0 = got.length;
  await report(at(9, 12), phones, phoneJobs);
  assert.equal(got.slice(n0).filter(m => m.title.startsWith('☀️')).length, 0);
});

await step('🛎️ التنبيهات: موقع بقاله 6 ساعات مقفول، واللفّات واقفة (مرة واحدة بس)', async () => {
  const st = (noonOk) => ({ status: { amazon: { ok: true, pages: 1, items: 1 }, noon: noonOk ? { ok: true, pages: 1, items: 5 } : { ok: false, pages: 0, items: 0, reason: 'الموقع منع (HTTP 503)' } } });
  await report(at(10, 9), [], st(true));
  let n0 = got.length;
  await report(at(10, 13), [], st(false));
  assert.equal(got.slice(n0).filter(m => m.title.includes('نون مقفول')).length, 0);    // 4 ساعات بس
  await report(at(10, 16), [], st(false));
  assert.deepEqual(got.slice(n0).filter(m => m.title.includes('نون مقفول')).map(m => m.title), ['⚠ نون مقفول بقاله 7 ساعات']);
  n0 = got.length;
  await report(at(10, 17), [], st(false));
  assert.equal(got.slice(n0).filter(m => m.title.includes('مقفول')).length, 0);
  // اللفّات واقفة: المنبّه بيلاحظ إن مفيش أسعار وصلت من ساعتين ونص
  const r = await app('/api/alarm', { token: GOOD_TOKEN }), t = r.alarm.url.split('t=')[1];
  n0 = got.length;
  await fetch(BASE + '/api/tick?t=' + t + '&now=' + at(10, 18));
  assert.equal(got.slice(n0).filter(m => m.title === '⏸️ اللفّات واقفة').length, 0);
  await fetch(BASE + '/api/tick?t=' + t + '&now=' + at(10, 20));
  await fetch(BASE + '/api/tick?t=' + t + '&now=' + at(10, 20, 10));
  assert.equal(got.slice(n0).filter(m => m.title === '⏸️ اللفّات واقفة').length, 1);
  await app('/api/alarm/delete', {});
});

console.log('\nكل التجارب نجحت ✔');
if (process.env.KEEP) { console.log(`السيرفر شغال على ${BASE}/?k=${APP_KEY}`); await new Promise(() => {}); }
stop(); process.exit(0);
