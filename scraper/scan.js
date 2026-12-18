// اللفّة: بتاخد الخطة من الـ Worker، تقرا صفحات البحث والمنتجات اللي بتتابعها بهدوء، وتبعت كل النتايج في طلب واحد
import { openBrowser, getPage, politeWait, sleep, parsePrice, parseRating, parseCount, usePageServer } from './lib.js';
import * as amazon from './sites/amazon.js';
import { extractModel, sameModel } from '../shared/judge.js';
import * as noon from './sites/noon.js';
import * as jumia from './sites/jumia.js';
import * as btech from './sites/btech.js';
import * as carrefour from './sites/carrefour.js';
import * as raya from './sites/raya.js';
import * as twob from './sites/twob.js';
import * as dream from './sites/dream.js';

import { existsSync } from 'node:fs';
if (existsSync(new URL('../STOPPED', import.meta.url))) { console.log('الأداة متوقفة (STOPPED)'); process.exit(0); }

const SITES = { amazon, noon, jumia, btech, carrefour, raya, twob, dream };
const WORKER = process.env.WORKER || 'https://price-radar.mostafasukar33.workers.dev';
const DRY = process.env.DRY === '1';
const MAX_ITEMS_PER_PAGE = 30;
const HOME = !process.env.GITHUB_ACTIONS && !!process.env.RUN_SECRET;   // كمبيوتر البيت
const MAX_VERIFY = HOME ? 5 : 2;   // كام صفحة منتج من أمازون نتأكد فيها من البايع في اللفّة (البيت مبيترفضش زي السيرفرات فبيتأكد من أكتر)
const MAX_WATCH = 10;
const MAX_REFUSALS = 2;   // الموقع لو رفض مرتين في نفس اللفّة بنسيبه لحد اللفّة الجاية

// مفتاح اللفّة: توكن OIDC من GitHub (مفيش سر متخزن في أي حتة)، أو RUN_SECRET على كمبيوتر البيت. التوكن بيتستخدم لحد قبل ما يخلص بدقيقة
let TOKEN = null, TOKEN_EXP = 0;
async function authHeader() {
  if (process.env.ACTIONS_ID_TOKEN_REQUEST_URL) {
    if (!TOKEN || Date.now() / 1000 > TOKEN_EXP - 60) {
      const r = await fetch(process.env.ACTIONS_ID_TOKEN_REQUEST_URL + '&audience=price-radar', { headers: { Authorization: 'Bearer ' + process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN } });
      TOKEN = (await r.json()).value;
      try { TOKEN_EXP = JSON.parse(Buffer.from(TOKEN.split('.')[1], 'base64url').toString()).exp || 0; } catch (e) { TOKEN_EXP = 0; }
    }
    return 'Bearer ' + TOKEN;
  }
  return 'Secret ' + (process.env.RUN_SECRET || '');
}
// على GitHub الصفحات بتتطلب من سيرفر الأداة الأول، وعلى كمبيوتر البيت بتتطلب مباشرة الأول
if (process.env.ACTIONS_ID_TOKEN_REQUEST_URL || process.env.RUN_SECRET) usePageServer(WORKER, authHeader, !!process.env.GITHUB_ACTIONS);

async function api(path, body) {
  const r = await fetch(WORKER + path, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: await authHeader(), 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const t = await r.text();
  if (!r.ok) throw new Error(path + ' ' + r.status + ' ' + t.slice(0, 200));
  return JSON.parse(t);
}

function clean(site, cat, q, p) {
  const price = parsePrice(p.priceTxt);
  if (!price || !p.title || !p.url) return null;
  const was = parsePrice(p.wasTxt);
  const o = {
    pid: p.pid, site, cat, q, title: p.title.replace(/\s+/g, ' ').trim().slice(0, 220), url: p.url, image: p.image || '',
    price, was: was && was > price ? was : null,
    rating: parseRating(p.ratingTxt), count: parseCount(p.countTxt),
    inStock: p.unavailable ? false : true,
    trusted: null,
    ...(p.prime ? { prime: true } : {}),
    ...(p.seller ? { seller: String(p.seller).slice(0, 60) } : {}),   // اسم البايع (راية: راية نفسها أو المحل الشريك)
  };
  if (site === 'noon') o.trusted = p.express ? true : null;
  else if (site === 'amazon' && p.prime) o.trusted = true;   // Prime: أمازون بيشحنه ويضمن الرجوع (أعلى ثقة عند صاحب الأداة)
  else if (p.trusted != null) o.trusted = p.trusted;   // جوميا إكسبريس/المتجر الرسمي، وبي تك وكارفور وراية و2B ودريم لما البايع هو نفسه
  return o;
}

const plan = DRY
  ? { jobs: [{ cat: 'audio', q: process.env.PROBE_QUERY || 'سماعات سوني' }], sites: (process.env.PROBE_SITES || 'amazon,noon').split(','), watch: [], summaries: {}, minDisc: 15 }
  : await api('/api/run/plan?sites=' + Object.keys(SITES).join(',') + (process.env.SEARCH === '1' ? '&search=1' : '') + (process.env.GITHUB_EVENT_NAME && process.env.GITHUB_EVENT_NAME !== 'schedule' ? '&force=1' : ''));   // بإيدك = تلف على طول، و«دوّر دلوقتي» = البحث بس
if (plan.skip) { console.log('مفيش لفّة من هنا: ' + plan.reason); process.exit(0); }
console.log(`الخطة: ${plan.jobs.map(j => j.cat + ' «' + j.q + '»').join('، ')} — المواقع: ${plan.sites.join('، ')} — بتابع ${plan.watch.length}`);

const { browser, context } = await openBrowser();
const status = {};
const obs = [];
const started = Date.now();
const DEBUG = DRY ? [] : null;
for (const sid of plan.sites.filter(s => SITES[s])) if (plan.jobs.length) status[sid] = { ok: true, pages: 0, items: 0, missed: 0, refused: 0, reason: null };
const tired = sid => status[sid].refused >= MAX_REFUSALS;

// صفحة بحث واحدة. بترجع true لو اتقرت، false لو الموقع رفض (ونرجعلها في الآخر)، null لو مشكلة تانية (منرجعلهاش)
async function readSearch(sid, job) {
  const site = SITES[sid], st = status[sid];
  const g = await getPage(context, site.searchUrl(job.q), site);
  if (!g.ok) {
    st.reason = g.reason;
    console.log(`${sid} «${job.q}»: ${g.reason}`);
    if (g.blocked) { st.refused++; return false; }
    st.missed++; return null;
  }
  const raw = await site.extractSearch(g.page).catch(e => { console.log(sid, 'قراية:', e.message); return []; });
  if (DEBUG && raw.length) DEBUG.push({ sid, sample: raw.slice(0, 2).map(r => r._html || '').filter(Boolean), extra: site.debugPage ? await site.debugPage(g.page, raw).catch(e => e.message) : null });
  await g.page.close();
  st.pages++;
  const items = raw.filter(p => !p.sponsored).map(p => clean(sid, job.cat, job.q, p)).filter(Boolean).slice(0, MAX_ITEMS_PER_PAGE);
  st.items += items.length;
  obs.push(...items);
  console.log(`${sid} «${job.q}»: ${raw.length} كارت، ${items.length} منتج بسعر`);
  return true;
}

// المواقع بالتبادل (أمازون، نون، أمازون، نون...) علشان الطلبات على نفس الموقع تبقى متباعدة.
// لو موقع رفض صفحة منقفش عنده: بنكمّل بالباقي ونرجع للصفحة دي مرة واحدة في الآخر بعد استراحة. ولو رفض مرتين بنسيبه لحد اللفّة الجاية
const again = [];
for (const job of plan.jobs) for (const sid of Object.keys(status)) {
  if (tired(sid)) { status[sid].missed++; continue; }
  if (await readSearch(sid, job) === false) again.push({ sid, job });
  await politeWait();
}
if (again.some(t => !tired(t.sid))) {
  console.log(`استراحة قبل ما نرجع لـ ${again.length} صفحة اترفضت`);
  await sleep(25000 + Math.random() * 15000);
  for (const { sid, job } of again) {
    if (tired(sid)) { status[sid].missed++; continue; }
    if (await readSearch(sid, job) === false) status[sid].missed++;
    await politeWait();
  }
}
// الموقع «مقفول» بس لو مقريناش منه ولا صفحة. لو صفحة واحدة بس اترفضت الموقع شغال عادي
for (const st of Object.values(status)) { st.ok = st.pages > 0; if (st.ok && !st.missed) st.reason = null; }

// أمازون: نتأكد من البايع والمخزن لأقوى عرضين بس (علشان منكترش طلبات)
if (status.amazon?.ok && !tired('amazon')) {
  const d = (plan.minDisc || 15) / 100;
  // المنتج اللي أرخص من نفس الموديل في موقع تاني في نفس اللفّة له الأولوية: ده عرض حقيقي بس محتاج نعرف البايع
  const others = obs.filter(o => o.site !== 'amazon' && o.price).map(o => ({ o, m: extractModel(o.title) })).filter(x => x.m.codes.length || x.m.k);
  // Prime متأكدين منه من صفحة البحث، فمش محتاج صفحة المنتج
  const cand = obs.filter(o => o.site === 'amazon' && !o.prime).map(o => {
    const S = plan.summaries?.[o.pid];
    const histDrop = S && S.n >= 3 ? (S.avg - o.price) / S.avg : 0;
    const shown = o.was ? (o.was - o.price) / o.was : 0;
    const m = extractModel(o.title);
    const peer = m.codes.length || m.k ? others.filter(x => { const k = sameModel(m, x.m); return k === 'code' || (k === 'name' && Math.max(o.price, x.o.price) / Math.min(o.price, x.o.price) <= 1.6); }).reduce((lo, x) => Math.min(lo, x.o.price), Infinity) : Infinity;
    const peerDrop = peer < Infinity && o.price < peer ? (peer - o.price) / peer : 0;
    return { o, peerDrop, score: Math.max(histDrop, shown >= d ? shown / 2 : 0, peerDrop ? d / 2 + peerDrop : 0) };
  }).filter(x => x.score >= d / 2 || x.peerDrop > 0).sort((a, b) => b.score - a.score).filter((x, i, L) => L.findIndex(y => y.o.pid === x.o.pid) === i).slice(0, MAX_VERIFY);
  for (const { o } of cand) {
    await politeWait();
    const g = await getPage(context, o.url, amazon);
    if (!g.ok) { console.log('amazon منتج:', g.reason); if (g.blocked) { status.amazon.refused++; break; } continue; }
    const p = await amazon.extractProduct(g.page).catch(() => null);
    await g.page.close();
    if (!p) continue;
    o.trusted = amazon.trustedSeller(p);
    o.seller = (p.seller || '').slice(0, 60);
    if (p.outOfStock || p.noBuyBox) o.inStock = false;
    const pp = parsePrice(p.priceTxt); if (pp) o.price = pp;
    if (!o.image && p.image) o.image = p.image;
    console.log(`amazon تأكيد ${o.pid}: بايع «${o.seller}» موثوق=${o.trusted} مخزن=${o.inStock}`);
  }
}

// المنتجات اللي بتتابعها
const watch = [];
for (const w of plan.watch.slice(0, MAX_WATCH)) {
  const site = SITES[w.site];
  const st = status[w.site] || (status[w.site] = { ok: true, pages: 0, items: 0, missed: 0, refused: 0, reason: null, watchOnly: true });
  if (!site || tired(w.site)) { watch.push({ id: w.id, ok: false, reason: st.reason || 'الموقع مقفول' }); continue; }
  if (!site.extractProduct) continue;   // الموقع ده مبنقراش صفحة المنتج فيه (بنتابعه من صفحات البحث)
  await politeWait();
  const g = await getPage(context, w.url, site);
  if (!g.ok) { watch.push({ id: w.id, ok: false, reason: g.reason }); if (g.blocked) { st.refused++; st.reason = g.reason; } continue; }
  const p = await site.extractProduct(g.page).catch(() => null);
  await g.page.close();
  const price = p && parsePrice(p.priceTxt);
  watch.push(price ? { id: w.id, ok: true, price, title: (p.title || '').slice(0, 200), image: p.image || '', inStock: !p.outOfStock } : { id: w.id, ok: false, reason: 'مقدرناش نقرا السعر' });
}

await browser.close();
for (const [k, v] of Object.entries(status)) if (v.watchOnly) delete status[k];   // موقع اتطلب منه منتجات بتتابعها بس: حالته متتغيرش
const report = { startedAt: started, finishedAt: Date.now(), jobs: plan.jobs, status, obs, watch, ...(plan.search ? { search: true } : {}) };
console.log(`خلصت في ${Math.round((Date.now() - started) / 1000)} ثانية: ${obs.length} منتج — ` + Object.entries(status).map(([k, v]) => `${k}: ${v.ok ? 'اتقرى' : 'مقفول'} (${v.pages} صفحة، ${v.items} منتج${v.missed ? `، ${v.missed} صفحة مقريتش` : ''}${v.reason ? '، ' + v.reason : ''})`).join(' | '));
for (const [k, v] of Object.entries(status)) console.log(`::notice title=${k}::${v.ok ? 'اتقرى' : 'مقفول'} — ${v.pages} صفحة، ${v.items} منتج${v.missed ? ` — ${v.missed} صفحة مقريتش` : ''}${v.reason ? ' — ' + v.reason : ''}`);
if (DRY) {
  for (const o of obs.slice(0, 40)) console.log(JSON.stringify(o));
  const by = s => obs.filter(o => o.site === s);
  for (const d of DEBUG.filter((d, i) => i < 2 || /^amazon/.test(d.sid)).slice(0, 3)) { for (const h of d.sample) console.log(`--- كارت ${d.sid}:\n` + h.slice(0, 5000)); if (d.extra) console.log(`--- صفحة ${d.sid}:\n` + JSON.stringify(d.extra).slice(0, 6000)); }
  for (const s of Object.keys(status)) { const L = by(s); console.log(`::notice title=${s}-fields::سعر ${L.length} | مشطوب ${L.filter(o => o.was).length} | صورة ${L.filter(o => o.image).length} | تقييم ${L.filter(o => o.rating).length} | عدد تقييمات ${L.filter(o => o.count).length} | Prime ${L.filter(o => o.prime).length}`); }
} else {
  const res = await api('/api/run/report', report);
  console.log('الـ Worker:', JSON.stringify(res));
}
