// اللفّة: بتاخد الخطة من الـ Worker، تقرا صفحات البحث والمنتجات اللي بتتابعها بهدوء، وتبعت كل النتايج في طلب واحد
import { openBrowser, getPage, politeWait, parsePrice, parseRating, parseCount, usePageServer } from './lib.js';
import * as amazon from './sites/amazon.js';
import * as noon from './sites/noon.js';

const SITES = { amazon, noon };
const WORKER = process.env.WORKER || 'https://price-radar.mostafasukar33.workers.dev';
const DRY = process.env.DRY === '1';
const MAX_ITEMS_PER_PAGE = 30;
const MAX_VERIFY = 2;   // كام صفحة منتج من أمازون نتأكد فيها من البايع في اللفّة
const MAX_WATCH = 10;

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
  };
  if (site === 'noon') o.trusted = p.express ? true : null;
  return o;
}

const plan = DRY
  ? { jobs: [{ cat: 'audio', q: process.env.PROBE_QUERY || 'سماعات سوني' }], sites: ['amazon', 'noon'], watch: [], summaries: {}, minDisc: 15 }
  : await api('/api/run/plan' + (process.env.GITHUB_EVENT_NAME && process.env.GITHUB_EVENT_NAME !== 'schedule' ? '?force=1' : ''));   // بإيدك = تلف على طول
if (plan.skip) { console.log('مفيش لفّة من هنا: ' + plan.reason); process.exit(0); }
console.log(`الخطة: ${plan.jobs.map(j => j.cat + ' «' + j.q + '»').join('، ')} — المواقع: ${plan.sites.join('، ')} — بتابع ${plan.watch.length}`);

const { browser, context } = await openBrowser();
const status = {};
const obs = [];
const started = Date.now();

// كل موقع بيمشي لوحده: أول ما يمنع بنقف عنده ونكمّل بالباقي
for (const sid of plan.sites) {
  const site = SITES[sid];
  const st = status[sid] = { ok: true, pages: 0, items: 0, reason: null };
  for (const job of plan.jobs) {
    const g = await getPage(context, site.searchUrl(job.q), site);
    if (!g.ok) { Object.assign(st, { ok: g.blocked ? false : st.ok, reason: g.reason }); console.log(`${sid}: ${g.reason}`); if (g.blocked) break; else continue; }
    const raw = await site.extractSearch(g.page).catch(e => { console.log(sid, 'قراية:', e.message); return []; });
    await g.page.close();
    st.pages++;
    const items = raw.filter(p => !p.sponsored).map(p => clean(sid, job.cat, job.q, p)).filter(Boolean).slice(0, MAX_ITEMS_PER_PAGE);
    st.items += items.length;
    obs.push(...items);
    console.log(`${sid} «${job.q}»: ${raw.length} كارت، ${items.length} منتج بسعر (${g.via === 'server' ? 'من سيرفر الأداة' : 'طلب مباشر'})`);
    if (!items.length && !raw.length) st.reason = 'الصفحة فتحت بس مفيهاش منتجات';
    await politeWait();
  }
}

// أمازون: نتأكد من البايع والمخزن لأقوى عرضين بس (علشان منكترش طلبات)
if (status.amazon?.ok !== false && plan.sites.includes('amazon')) {
  const d = (plan.minDisc || 15) / 100;
  const cand = obs.filter(o => o.site === 'amazon').map(o => {
    const S = plan.summaries?.[o.pid];
    const histDrop = S && S.n >= 3 ? (S.avg - o.price) / S.avg : 0;
    const shown = o.was ? (o.was - o.price) / o.was : 0;
    return { o, score: Math.max(histDrop, shown >= d ? shown / 2 : 0) };
  }).filter(x => x.score >= d / 2).sort((a, b) => b.score - a.score).slice(0, MAX_VERIFY);
  for (const { o } of cand) {
    await politeWait();
    const g = await getPage(context, o.url, amazon);
    if (!g.ok) { console.log('amazon منتج:', g.reason); if (g.blocked) break; else continue; }
    const p = await amazon.extractProduct(g.page).catch(() => null);
    await g.page.close();
    if (!p) continue;
    o.trusted = amazon.trustedSeller(p);
    o.seller = (p.seller || '').slice(0, 60);
    if (p.outOfStock || p.noBuyBox) o.inStock = false;
    const pp = parsePrice(p.priceTxt); if (pp) o.price = pp;
    console.log(`amazon تأكيد ${o.pid}: بايع «${o.seller}» موثوق=${o.trusted} مخزن=${o.inStock}`);
  }
}

// المنتجات اللي بتتابعها
const watch = [];
for (const w of plan.watch.slice(0, MAX_WATCH)) {
  const site = SITES[w.site];
  if (!site || status[w.site]?.ok === false) { watch.push({ id: w.id, ok: false, reason: status[w.site]?.reason || 'الموقع مقفول' }); continue; }
  await politeWait();
  const g = await getPage(context, w.url, site);
  if (!g.ok) { watch.push({ id: w.id, ok: false, reason: g.reason }); if (g.blocked) status[w.site] = { ...(status[w.site] || {}), ok: false, reason: g.reason }; continue; }
  const p = await site.extractProduct(g.page).catch(() => null);
  await g.page.close();
  const price = p && parsePrice(p.priceTxt);
  watch.push(price ? { id: w.id, ok: true, price, title: (p.title || '').slice(0, 200), image: p.image || '', inStock: !p.outOfStock } : { id: w.id, ok: false, reason: 'مقدرناش نقرا السعر' });
}

await browser.close();
const report = { startedAt: started, finishedAt: Date.now(), jobs: plan.jobs, status, obs, watch };
console.log(`خلصت في ${Math.round((Date.now() - started) / 1000)} ثانية: ${obs.length} منتج — ` + Object.entries(status).map(([k, v]) => `${k}: ${v.ok ? 'اتقرى' : 'مقفول'} (${v.pages} صفحة، ${v.items} منتج${v.reason ? '، ' + v.reason : ''})`).join(' | '));
for (const [k, v] of Object.entries(status)) console.log(`::notice title=${k}::${v.ok ? 'اتقرى' : 'مقفول'} — ${v.pages} صفحة، ${v.items} منتج${v.reason ? ' — ' + v.reason : ''}`);
if (DRY) {
  for (const o of obs.slice(0, 40)) console.log(JSON.stringify(o));
  const by = s => obs.filter(o => o.site === s);
  for (const s of Object.keys(status)) { const L = by(s); console.log(`::notice title=${s}-fields::سعر ${L.length} | مشطوب ${L.filter(o => o.was).length} | صورة ${L.filter(o => o.image).length} | تقييم ${L.filter(o => o.rating).length} | عدد تقييمات ${L.filter(o => o.count).length}`); }
} else {
  const res = await api('/api/run/report', report);
  console.log('الـ Worker:', JSON.stringify(res));
}
