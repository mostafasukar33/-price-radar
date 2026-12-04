// رادار العروض — الـ Worker: بيقدّم الأداة (PWA) وAPI صغيرة، وبيحكم على العروض، وبيبعت الإشعارات.
// التخزين: Durable Object واحد بـ SQLite جواه (جدولين بس: kv و hist). مفيش cron هنا خالص: كل الشغل بيحصل لما اللفّة تبعت نتايجها.
import { DurableObject } from 'cloudflare:workers';
import { judge, computeSummary, cairoDay, cairoParts, extractModel, sameModel, mergeSettings, CATEGORIES, SITE_NAMES, HOME_ONLY, fmt, unitInfo, scoreOf, matchesQuery, isAccessory, bannedWord, UNIT_AR, normName } from '../../shared/judge.js';
import { QUERIES } from '../../shared/queries.js';
import { pushSend, pushOk } from './push.js';
import { verifyOidc } from './oidc.js';

const CATS_PER_RUN = 2;
const CATS_PER_RUN_HOME = 4;   // كمبيوتر البيت مبيترفضش زي السيرفرات، فبيدوّر على أقسام أكتر في كل لفّة
const KEEP_ITEM_MS = 12 * 3600e3;    // العرض بيفضل ظاهر 12 ساعة من آخر مرة شفناه
const PEER_MS = 36 * 3600e3;         // سعر الموقع التاني بيتحسب لو شفناه في آخر 36 ساعة
const MAX_PRODUCTS_PER_CAT = 1500;
const MAX_WATCH = 20;
const MODEL_V = 4;                   // لما قواعد كود الموديل تتغير (shared/judge.js) الرقم ده بيزيد، وكل منتج بيتحسب كوده من جديد أول ما يتشاف
// لو موقع منع لفّتين ورا بعض بنسيبه يرتاح (منطلبش منه حاجة خالص): ساعة، وبعدين ساعتين، وبعدين 4 ساعات بالكتير. أول ما يتقرى تاني العدّاد بيتصفّر
const restMs = fails => fails >= 2 ? Math.min(3600e3 * 2 ** (fails - 2), 4 * 3600e3) : 0;
const restUntil = s => s && !s.ok && s.fails >= 2 ? s.at + restMs(s.fails) : 0;
const NAME_RATIO = 1.6;              // مطابقة الموبايل بالاسم بتترفض لو سعر واحد أغلى من التاني بأكتر من 60% (غالباً موبايل تاني)
const UNIT_CATS = new Set(['grocery', 'beauty', 'want']);   // الأقسام اللي بنحسب فيها سعر الكيلو/اللتر/الحتة
const ANNOUNCE = 1;                  // لما يزيد: إشعار «الأداة اتحدّثت» بيوصل لكل الموبايلات مرة واحدة (أول لفّة بين 9 الصبح و11 بالليل)
const HOME_DOWN_MS = 90 * 60e3, SITE_DOWN_MS = 6 * 3600e3, STALL_MS = 150 * 60e3;
// ذوقك: كل 3 منتجات طنّشتها من قسم في آخر 30 يوم = درجة أقل لعروض القسم ده (لحد 3)، وكل مرة فتحت منتج منه = ربع درجة زيادة (لحد درجة)
const tasteAdj = (taste, cat) => { const c = taste?.c?.[cat]; if (!c) return 0; return Math.round(Math.max(-3, Math.min(1, Math.min(1, (c.o || []).length * 0.25) - Math.min(3, Math.floor((c.h || []).length / 3)))) * 2) / 2; };
const clampSc = x => Math.max(1, Math.min(10, Math.round(x * 2) / 2));
const unitPrice = (price, u) => u ? { k: u.k, up: u.k === 'pc' ? Math.round(price / u.q * 100) / 100 : Math.round(price / u.q) } : null;
const CAT_NAMES = Object.fromEntries(CATEGORIES);
CAT_NAMES.want = 'كلماتك';

const clockAr = ts => { const p = cairoParts(ts), h = p.hour % 12 || 12, d = cairoDay(Date.now()) - cairoDay(ts); return `${d === 1 ? 'امبارح ' : d > 1 ? `من ${d} أيام ` : ''}الساعة ${h}:${String(p.minute).padStart(2, '0')} ${p.hour < 12 ? 'الصبح' : 'بالليل'}`; };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
function same(a, b) { if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false; let x = 0; for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i); return x === 0; }
const short = (s, n) => { s = String(s || ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
// صورة المنتج: لينك https حقيقي بس (نون ساعات بيحط صورة فاضية «placeholder» مكان الصورة لحد ما الصفحة تتحمّل)
const img = u => { u = String(u || ''); return /^https:\/\//.test(u) && !/placeholder|\.svg(\?|$)/i.test(u) ? u.slice(0, 400) : ''; };

// ---------- طلب الصفحات من هنا ----------
// أمازون ونون بيقفلوا على سيرفرات GitHub، بس بيفتحوا عادي من شبكة كلاود فلير. فاللفّة بتطلب الصفحة من هنا وبتقراها هي.
// صفحات المواقع اللي بنقرا منها بس (مش بروكسي مفتوح)، ومن غير أي تخزين.
const PAGE_HOSTS = new Set(['www.amazon.eg', 'www.noon.com', 'www.jumia.com.eg', 'btech.com', 'www.btech.com', 'www.carrefouregypt.com']);
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
async function getSitePage(target) {
  let u; try { u = new URL(target); } catch (e) { return json({ ok: false, error: 'اللينك غلط' }, 400); }
  if (u.protocol !== 'https:' || !PAGE_HOSTS.has(u.hostname)) return json({ ok: false, error: 'المواقع اللي بنقرا منها بس' }, 400);
  try {
    const r = await fetch(u.href, {
      headers: { 'User-Agent': UA, 'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8', 'Accept-Language': 'ar-EG,ar;q=0.9,en;q=0.8' },
      redirect: 'follow', signal: AbortSignal.timeout(25000),
    });
    const fin = r.url ? new URL(r.url) : u;
    if (!PAGE_HOSTS.has(fin.hostname)) { r.body?.cancel(); return json({ ok: false, error: 'الموقع حوّل لمكان تاني' }, 502); }
    return new Response(r.body, { status: r.status, headers: { 'content-type': r.headers.get('content-type') || 'text/html; charset=utf-8', 'x-site-status': String(r.status), 'x-final-url': fin.href, 'cache-control': 'no-store' } });
  } catch (e) { return json({ ok: false, error: String(e.message || e).slice(0, 80) }, 504); }
}
// ---------- المنبّه ----------
// جدول GitHub بيتأخر. موقع منبّه ببلاش (cron-job.org) بيخبّط على /api/tick كل 10 دقايق، والـ Worker بيشغّل لفّة GitHub
// بمفتاح GitHub صاحب الريبو حطه في الأداة (متخزن هنا ومبيرجعش أبداً) — بس لو آخر لفّة عدّى عليها 25 دقيقة
const ghHeaders = token => ({ Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'price-radar' });
const ghErr = st => st === 401 ? 'مفتاح GitHub مش شغال (يمكن خلص أو اتمسح)' : st === 403 ? 'المفتاح محتاج صلاحية Actions: Read and write' : st === 404 ? 'المفتاح مش شايف الريبو (لازم تختار -price-radar)' : 'GitHub رد بـ ' + st;
const PENDING_MS = 15 * 60e3;
const ghApi = env => env.GH_API || 'https://api.github.com';   // GH_API للاختبار بس (GitHub وهمي على الجهاز)   // لفّة اتطلبت ولسه مبعتتش نتيجتها

// توكن اللفّة بيتأكد منه مرة واحدة وبعدين بيتفتكر لحد ما يخلص (علشان كل صفحة متاخدش وقت)
const OK_TOKENS = new Map();
async function oidcOk(token, env, workflows) {
  const k = workflows.join(',') + '|' + token, t = OK_TOKENS.get(k);
  if (t && t > Date.now() / 1000) return true;
  const c = await verifyOidc(token, env, workflows);
  if (!c) return false;
  if (OK_TOKENS.size > 50) OK_TOKENS.clear();
  OK_TOKENS.set(k, c.exp);
  return true;
}

export class Radar extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT) WITHOUT ROWID;
                   CREATE TABLE IF NOT EXISTS hist (cat TEXT PRIMARY KEY, v TEXT) WITHOUT ROWID;`);
  }
  // ---------- تخزين ----------
  getMany(keys) {
    const o = {};
    for (const r of this.sql.exec(`SELECT k, v FROM kv WHERE k IN (${keys.map(() => '?').join(',')})`, ...keys)) o[r.k] = JSON.parse(r.v);
    return o;
  }
  put(k, v) { this.sql.exec('INSERT OR REPLACE INTO kv VALUES (?, ?)', k, JSON.stringify(v)); }
  getHist(cats) {
    const o = {};
    if (!cats.length) return o;
    for (const r of this.sql.exec(`SELECT cat, v FROM hist WHERE cat IN (${cats.map(() => '?').join(',')})`, ...cats)) o[r.cat] = JSON.parse(r.v);
    return o;
  }
  putHist(cat, v) { this.sql.exec('INSERT OR REPLACE INTO hist VALUES (?, ?)', cat, JSON.stringify(v)); }

  // ---------- خطة اللفّة ----------
  // src: 'home' (كمبيوتر البيت) أو 'github'. لو كمبيوتر البيت لفّ في آخر 90 دقيقة، لفّة GitHub بتقف (هي احتياطي بس لما الكمبيوتر يبقى مقفول)
  // جدول GitHub بيخبّط كل 10 دقايق (لأنه بيتأخر وساعات بيفوّت)، بس اللفّة بتحصل بس لو آخر لفّة عدّى عليها 25 دقيقة.
  // force: لفّة بإيدك (run-now أو زرار GitHub). check: سؤال بس «فيه لفّة ولا لأ؟» من غير ما الدور يتحرك
  // known: المواقع اللي كود اللفّة يعرف يقراها (اللفّة القديمة مبتبعتهاش = أمازون ونون بس، علشان كمبيوتر لسه متحدّثش ميقعش)
  plan(src = 'github', { force = false, check = false, now = Date.now(), known = null } = {}) {
    const { settings: s0, state: st0, watch: w0 } = this.getMany(['settings', 'state', 'watch']);
    const settings = mergeSettings(s0), state = st0 || {}, watch = w0 || [];
    if (src === 'github' && state.lastHome && now - state.lastHome < 90 * 60e3) return { skip: true, reason: 'كمبيوتر البيت شغال' };
    if (src === 'github' && !force && state.lastRun && now - state.lastRun.at < 25 * 60e3) return { skip: true, reason: 'آخر لفّة كانت من أقل من 25 دقيقة' };
    if (check) {
      if (state.pending && now - state.pending < PENDING_MS) return { skip: true, reason: 'فيه لفّة لسه بادية' };
      state.pending = now; this.put('state', state);
      return { skip: false };
    }
    state.rot = state.rot || 0; state.qi = state.qi || {}; state.wi = state.wi || 0;
    const on = CATEGORIES.map(c => c[0]).filter(c => settings.cats[c].on);
    const jobs = [];
    for (let i = 0; i < Math.min(src === 'home' ? CATS_PER_RUN_HOME : CATS_PER_RUN, on.length); i++) {
      const cat = on[(state.rot + i) % on.length], L = QUERIES[cat];
      const qi = state.qi[cat] || 0;
      jobs.push({ cat, q: L[qi % L.length] });
      state.qi[cat] = qi + 1;
    }
    state.rot = on.length ? (state.rot + jobs.length) % on.length : 0;
    // كلماتك + المنتجات اللي بتتابعها بالاسم: كلمة كل لفّة (كمبيوتر البيت كلمتين)
    const want = [...new Set([...(settings.want || []), ...watch.filter(w => w.q).map(w => w.q)].filter(Boolean))];
    for (let i = 0; i < Math.min(src === 'home' ? 2 : 1, want.length); i++) { jobs.push({ cat: 'want', q: want[state.wi % want.length] }); state.wi++; }
    this.put('state', state);
    // ملخص صغير للّفّة علشان تختار أنهي منتجات أمازون تتأكد من بايعها
    const H = this.getHist([...new Set(jobs.map(j => j.cat))]), summaries = {}, today = cairoDay();
    for (const b of Object.values(H)) for (const [pid, p] of Object.entries(b.p || {})) {
      const S = b.sumDay === today ? p.S : computeSummary(p.h, today);
      if ((S && S.n >= 3) || p.tr != null) summaries[pid] = { n: S?.n || 0, avg: S?.avg || 0, tr: p.tr ?? null };
    }
    const sites = Object.keys(SITE_NAMES).filter(k => settings.sites[k] && now >= restUntil((state.sites || {})[k]) && (src === 'home' || !HOME_ONLY.has(k)) && (known ? known.includes(k) : ['amazon', 'noon'].includes(k)));
    return { jobs, sites, minDisc: settings.minDisc, summaries, watch: watch.filter(w => w.url && sites.includes(w.site)).map(w => ({ id: w.id, url: w.url, site: w.site })) };
  }

  // ---------- نتايج اللفّة ----------
  async report(R, origin, src = 'github') {
    const now = (this.env.PUSH_TEST && R.now) || Date.now(), today = cairoDay(now), hour = cairoParts(now).hour;   // R.now للاختبار بس
    const K = this.getMany(['settings', 'state', 'snap', 'notified', 'watch', 'subs', 'taste', 'units']);
    const settings = mergeSettings(K.settings), state = K.state || {}, snap = K.snap || {}, notified = K.notified || {}, taste = K.taste || {}, units = K.units || {};
    let watch = K.watch || [], subs = K.subs || [], subsChanged = false, unitsChanged = false;
    const hidden = taste.h || {};
    const obs = (R.obs || []).filter(o => o && o.pid && o.price > 0 && SITE_NAMES[o.site] && (CAT_NAMES[o.cat]));
    for (const o of obs) o.image = img(o.image);
    const cats = [...new Set(obs.map(o => o.cat))];
    const H = this.getHist(cats);
    const counts = { hot: 0, good: 0, ign: 0, none: 0 };
    const fresh = [];   // عروض جديدة ممكن نبعت عليها إشعار

    for (const cat of cats) {
      const b = H[cat] || { p: {}, sumDay: 0 };
      // الملخص (أقل سعر ومتوسط 30 يوم) بيتحسب مرة واحدة في اليوم لكل قسم
      if (b.sumDay !== today) {
        for (const [pid, p] of Object.entries(b.p)) {
          if ((p.ls || 0) < today - 30 || !SITE_NAMES[p.s]) { delete b.p[pid]; continue; }
          p.h = (p.h || []).filter(([d]) => d >= today - 31);
          p.S = computeSummary(p.h, today);
        }
        b.sumDay = today;
      }
      const L = obs.filter(o => o.cat === cat);
      // نسجّل السعر: أقل سعر في اليوم بس
      for (const o of L) {
        const p = b.p[o.pid] || (b.p[o.pid] = { h: [], S: null });
        Object.assign(p, { t: o.title, u: o.url, i: o.image, s: o.site, lp: o.price, la: now, ls: today });
        if (!p.m || p.mt !== o.title || p.mv !== MODEL_V) { const m = extractModel(o.title); p.m = { c: m.codes, g: m.storage, u: m.cpu, k: m.k || null, r: m.r || null }; p.mt = o.title; p.mv = MODEL_V; }
        if (o.trusted === true || o.trusted === false) { p.tr = o.trusted; p.trd = today; }
        else if (p.tr != null && today - (p.trd || 0) <= 7) o.trusted = p.tr;
        const last = p.h[p.h.length - 1];
        if (last && last[0] === today) last[1] = Math.min(last[1], o.price); else p.h.push([today, o.price]);
      }
      // الحكم
      const prods = Object.entries(b.p);
      for (const o of L) {
        // منتج ظاهر في قسمه (ومقارن بالمواقع التانية) وطلع تاني في كلماتك أو البحث بالاسم: حكم القسم هو اللي يفضل
        if (cat === 'want' && snap[o.pid] && snap[o.pid].cat !== 'want') continue;
        const p = b.p[o.pid], me = { codes: p.m.c, storage: p.m.g, cpu: p.m.u, k: p.m.k, r: p.m.r };
        // نفس المنتج في مواقع تانية: بكود الموديل، أو (للموبايلات) بالاسم لو السعرين قريبين من بعض
        const peers = me.codes.length || me.k ? prods.filter(([pid, q]) => {
          if (pid === o.pid || q.s === o.site || !SITE_NAMES[q.s] || q.la < now - PEER_MS || !q.m) return false;
          const kind = sameModel(me, { codes: q.m.c, storage: q.m.g, cpu: q.m.u, k: q.m.k, r: q.m.r });
          return kind === 'code' || (kind === 'name' && Math.max(q.lp, o.price) / Math.min(q.lp, o.price) <= NAME_RATIO);
        }).map(([, q]) => ({ site: q.s, price: q.lp, trusted: q.tr ?? null, url: q.u })) : [];
        const J = judge({ ...o }, p.S, p.h, peers, settings, today, cat === 'want' ? null : settings.cats[cat]);
        const other = peers.reduce((m, q) => !m || q.price < m.price ? q : m, null), S = p.S && p.S.n >= 3 ? p.S : null;
        let v = J.verdict === 'ignored' ? 'ign' : J.verdict;
        let vh = null;   // الحكم الحقيقي للي طنّشته (علشان لو رجّعته يرجع زي ما كان من غير ما نستنى لفّة)
        if (hidden[o.pid] && v !== 'none') { vh = v === 'ign' ? null : v; v = 'ign'; J.reason = 'انت طنّشته'; }
        counts[v]++;
        if (v === 'none') { delete snap[o.pid]; continue; }
        const prev = snap[o.pid];
        snap[o.pid] = { pid: o.pid, site: o.site, cat, title: o.title, url: o.url, image: o.image || (prev && prev.image) || '', price: o.price, was: o.was || null, rating: o.rating || null, tr: o.trusted ?? null,
          avg: S ? S.avg : null, low: S ? S.min : null, other: other ? { s: other.site, p: other.price } : null,
          v, why: J.why, reason: J.reason || null, collecting: J.collecting, real: J.realDisc, shown: J.shownDisc, at: now, since: prev && prev.v === v ? prev.since : now,
          score: J.score, vh, others: peers.sort((x, y) => x.price - y.price).slice(0, 3).map(q => ({ s: q.site, p: q.price, u: q.url })),
          unit: UNIT_CATS.has(cat) ? unitPrice(o.price, unitInfo(o.title)) : null };
        // الإشعار: لقطة (أو عرض كويس لو «اللقطات بس» مقفول)، ودرجته بعد ذوقك 4 أو أكتر
        if ((v === 'hot' || (v === 'good' && !settings.notify.hotOnly)) && J.score + tasteAdj(taste, cat) >= 4) fresh.push(snap[o.pid]);
      }
      // نخلي الحزمة صغيرة
      const ids = Object.keys(b.p);
      if (ids.length > MAX_PRODUCTS_PER_CAT) ids.sort((x, y) => (b.p[x].la || 0) - (b.p[y].la || 0)).slice(0, ids.length - MAX_PRODUCTS_PER_CAT).forEach(x => delete b.p[x]);
      this.putHist(cat, b);
      state.tracked = state.tracked || {}; state.tracked[cat] = Object.keys(b.p).length;
    }
    // العروض القديمة واللي بقت برّه الإعدادات بتختفي، وكمان العرض اللي كان معتمد على مقارنة بموقع تاني والمنتج طلع ملوش كود موديل (مقارنة غلط زي لابتوبين فيهم 1920X1080)
    const half = (settings.minDisc || 15) / 200;
    for (const [pid, it] of Object.entries(snap)) {
      const em = (it.v !== 'ign' && (it.why || []).some(w => /^✔ أرخص من /.test(w)) && !(it.real >= half)) ? extractModel(it.title) : null;
      const wrongPeer = !!em && !em.codes.length && !em.k;
      if (wrongPeer || it.at < now - KEEP_ITEM_MS || !settings.sites[it.site] || (it.cat !== 'want' && !settings.cats[it.cat]?.on)) delete snap[pid];
    }

    // ---------- الأرخص بالكيلو/اللتر/الحتة (السوبر ماركت) ----------
    // لكل كلمة بحث: المنتجات اللي في نفس الوحدة، ولو 3 أو أكتر بنحتفظ بأرخص 3 ونكتب على أرخصهم إنه الأرخص بجد
    const groups = {};
    for (const o of obs) {
      if (o.cat !== 'grocery' || o.inStock === false || hidden[o.pid] || bannedWord(o.title, settings.ban)) continue;
      const u = unitPrice(o.price, unitInfo(o.title)); if (!u) continue;
      (groups[o.q + '|' + u.k] = groups[o.q + '|' + u.k] || []).push({ pid: o.pid, site: o.site, title: short(o.title, 160), url: o.url, image: o.image, price: o.price, up: u.up });
    }
    for (const [key, L] of Object.entries(groups)) {
      const seen = new Set(), list = L.sort((a, b) => a.up - b.up).filter(x => !seen.has(x.pid) && seen.add(x.pid));
      if (list.length < 3) continue;
      const [q, k] = key.split('|');
      units[q] = { k, n: list.length, at: now, list: list.slice(0, 3) };
      unitsChanged = true;
      const best = snap[list[0].pid], line = `✔ أرخص ${UNIT_AR[k]} في «${q}» (من ${list.length} منتج)`;
      if (best && !best.why.includes(line)) best.why = [...best.why.filter(w => !w.includes('في «')), line];
    }
    for (const [q, g] of Object.entries(units)) if (g.at < now - 3 * 864e5) { delete units[q]; unitsChanged = true; }

    // ---------- المنتجات اللي بتتابعها ----------
    const watchHits = [];
    let watchChanged = false;
    // بالاسم: أي منتج في اللفّة دي اسمه فيه كل الكلام (من غير إكسسوارات ولا كلمات متطنّشة ولا خلصان)
    const searched = new Set((R.jobs || []).map(j => normName(j.q)));
    for (const x of watch.filter(w => w.q)) {
      const L = obs.filter(o => o.inStock !== false && matchesQuery(o.title, x.q) && !(isAccessory(o.title) && !isAccessory(x.q)) && !bannedWord(o.title, settings.ban));
      const wasSearched = searched.has(normName(x.q));
      if (!L.length) { if (wasSearched) { x.checked = now; x.err = x.price == null ? 'ملقيناش حاجة بالاسم ده لسه' : null; watchChanged = true; } continue; }
      const best = L.reduce((a, b) => b.price < a.price ? b : a);
      Object.assign(x, { checked: now, err: null, price: best.price, at: now, title: short(best.title, 200), url: best.url, site: best.site, image: img(best.image) || x.image || null, n: L.length, inStock: true });
      x.low = x.low ? Math.min(x.low, best.price) : best.price;
      watchChanged = true;
      if (best.price <= x.target && (x.notified == null || best.price < x.notified)) { x.notified = best.price; watchHits.push(x); }
    }
    for (const w of R.watch || []) {
      const x = watch.find(y => y.id === w.id && !y.q); if (!x) continue;
      watchChanged = true;
      x.checked = now;
      if (!w.ok) { x.err = short(w.reason, 80); continue; }
      x.err = null; x.price = w.price; x.at = now; x.inStock = w.inStock !== false;
      if (w.title) x.title = short(w.title, 200);
      if (img(w.image)) x.image = img(w.image);
      x.low = x.low ? Math.min(x.low, w.price) : w.price;
      if (w.price <= x.target && x.inStock && (x.notified == null || w.price < x.notified)) { x.notified = w.price; watchHits.push(x); }
    }

    // ---------- الإشعارات ----------
    // لينك الأداة (app): pushSend بيحط فيه مفتاح كل موبايل (صاحب الأداة بمفتاحه، والضيف بلينك الضيف)
    const msgs = [];
    const toSend = fresh.filter(it => { const n = notified[it.pid]; return !n || it.price < n[0]; });
    for (const it of toSend) notified[it.pid] = [it.price, today];
    for (const [pid, n] of Object.entries(notified)) if (n[1] < today - 30) delete notified[pid];
    const dealMsg = it => ({
      title: it.v === 'hot' ? '🔥 لقطة — تستاهل' : '✅ عرض كويس',
      body: `${short(it.title, 70)}\n${fmt(it.price)} ج${it.was ? ` بدل ${fmt(it.was)}` : ''} — ${SITE_NAMES[it.site]}\n${(it.why.find(w => w.startsWith('✔')) || '')}`,
      url: it.url, tag: it.pid, image: it.image,
    });
    const watchMsg = x => ({ title: x.q ? `👁 لقينا «${short(x.q, 30)}» بالسعر اللي عاوزه` : '👁 وصل للسعر اللي عاوزه', body: `${short(x.title || 'منتج بتابعه', 70)}\n${fmt(x.price)} ج (كنت عاوزه ${fmt(x.target)} ج) — ${SITE_NAMES[x.site]}`, url: x.url, tag: 'w' + x.id, image: x.image });
    const items = [...toSend.sort((a, b) => (b.v === 'hot') - (a.v === 'hot') || (b.real || 0) - (a.real || 0)).map(dealMsg), ...(settings.notify.watch ? watchHits.map(watchMsg) : [])];
    const quiet = settings.notify.quiet && hour < 8;
    state.queue = state.queue || [];
    if (quiet) state.queue.push(...items.map(m => ({ t: m.title, b: m.body.split('\n')[0] })));
    else {
      if (state.queue.length) {
        const q = state.queue;
        msgs.push({ title: `☀️ صباح الخير — اتجمعلك ${q.length} ${q.length === 1 ? 'عرض' : 'عروض'} بالليل`, body: q.slice(0, 4).map(x => '• ' + short(x.b, 60)).join('\n'), app: origin, tag: 'morning' });
        state.queue = [];
      }
      if (items.length > 3) msgs.push({ title: `🔥 ${items.length} عروض جديدة`, body: items.slice(0, 4).map(m => '• ' + short(m.body.split('\n')[0], 60)).join('\n'), app: origin, tag: 'many' });
      else msgs.push(...items);
    }
    state.queue = state.queue.slice(-50);

    // ☀️ كل يوم الصبح (أول لفّة بعد 9): أحسن 5 عروض في إشعار واحد
    if (settings.notify.digest && !quiet && hour >= 9 && state.digestDay !== today) {
      const top = Object.values(snap).filter(it => (it.v === 'hot' || it.v === 'good') && settings.sites[it.site] && !hidden[it.pid])
        .map(it => ({ it, sc: clampSc((it.score ?? 5) + tasteAdj(taste, it.cat)) })).sort((a, b) => b.sc - a.sc || (b.it.real || 0) - (a.it.real || 0)).slice(0, 5);
      if (top.length) msgs.push({ title: `☀️ أحسن ${top.length === 1 ? 'عرض' : top.length + ' عروض'} النهارده`, body: top.map(({ it, sc }) => `• ${short(it.title, 38)} — ${fmt(it.price)} ج (${sc}/10)`).join('\n'), app: origin, tag: 'digest', image: top[0].it.image });
      if (top.length || hour >= 14) state.digestDay = today;
    }
    // 🆕 الأداة اتحدّثت: مرة واحدة لكل الموبايلات (صاحب الأداة واللي معاه)
    if ((state.ann || 0) < ANNOUNCE && hour >= 9 && hour < 23) {
      msgs.push({ title: '🆕 رادار العروض اتحدّث', body: 'درجة من 10 لكل عرض، ورسمة لسعر أي منتج (دوس عليه)، وسعر الكيلو في السوبر ماركت، وتتابع أي منتج باسمه، وكل يوم 9 الصبح أحسن 5 عروض.', app: origin, tag: 'ann' });
      state.ann = ANNOUNCE;
    }
    let sent = 0;
    const sendTo = async (list, m) => {
      const r = await pushSend(this.env, list, m);
      if (r.subs.length !== list.length) { const dead = new Set(list.filter(x => !r.subs.includes(x)).map(x => x.endpoint)); subs = subs.filter(x => !dead.has(x.endpoint)); subsChanged = true; }
      return r.sent;
    };
    for (const m of msgs) sent += await sendTo(subs, m);

    // ---------- حالة المواقع واللفّة ----------
    state.sites = state.sites || {};
    for (const k of Object.keys(state.sites)) if (!SITE_NAMES[k]) delete state.sites[k];
    for (const [sid, st] of Object.entries(R.status || {})) {
      if (!SITE_NAMES[sid]) continue;
      const prev = state.sites[sid] || {};
      // «مقفول» بس لو مقريناش منه ولا صفحة. صفحة اترفضت من كذا صفحة = شغال عادي (missed بيقول كام صفحة مقريتش)
      const ok = !!st.ok || (st.pages || 0) > 0;
      state.sites[sid] = { ok, at: now, reason: st.reason || null, pages: st.pages || 0, items: st.items || 0, missed: st.missed || 0, lastOk: ok && st.items ? now : prev.lastOk || null, fails: ok ? 0 : (prev.fails || 0) + 1, ...(!ok && prev.alerted ? { alerted: prev.alerted } : {}) };
    }

    // ---------- تنبيهات لصاحب الأداة بس: كمبيوتر البيت وقف/رجع، موقع بقاله 6 ساعات مقفول ----------
    const alerts = [];
    if (settings.notify.alerts && !quiet) {
      if (src === 'github' && state.lastHome && now - state.lastHome >= HOME_DOWN_MS && !state.homeDown) {
        alerts.push({ title: '🖥️ كمبيوتر البيت وقف', body: `آخر لفّة منه كانت ${clockAr(state.lastHome)}. اللفّات شغالة من GitHub دلوقتي بس أبطأ ومن غير جوميا. اتأكد إن الكمبيوتر شغال ومتوصل بالنت.`, app: origin, tag: 'home' });
        state.homeDown = now;
      }
      if (src === 'home' && state.homeDown) { alerts.push({ title: '✓ كمبيوتر البيت رجع يشتغل', body: 'اللفّات رجعت من البيت تاني.', app: origin, tag: 'home' }); delete state.homeDown; }
      for (const [sid, st] of Object.entries(state.sites)) {
        if (!settings.sites[sid] || st.ok || !st.lastOk || now - st.lastOk < SITE_DOWN_MS || st.alerted) continue;
        alerts.push({ title: `⚠ ${SITE_NAMES[sid]} مقفول بقاله ${Math.floor((now - st.lastOk) / 3600e3)} ساعات`, body: `${short(st.reason || 'الموقع بيمنع القراية', 80)}. هنفضل نجرّب لوحدنا، وعروضه هترجع أول ما يفتح.`, app: origin, tag: 'site-' + sid });
        st.alerted = now;
      }
    }
    if (src === 'home' && !settings.notify.alerts) delete state.homeDown;
    delete state.stall;   // لفّة وصلت = اللفّات مش واقفة
    for (const m of alerts) sent += await sendTo(subs.filter(x => !x.g), m);
    if (subsChanged) this.put('subs', subs);
    if (src === 'home') state.lastHome = now;
    state.lastRun = { at: now, src, took: Math.round(((R.finishedAt || now) - (R.startedAt || now)) / 1000), jobs: (R.jobs || []).map(j => ({ cat: j.cat, q: j.q })), counts, sent };
    this.put('state', state);
    this.put('snap', snap);
    if (toSend.length) this.put('notified', notified);
    if (watchChanged) this.put('watch', watch);
    if (unitsChanged) this.put('units', units);
    return { ok: true, products: obs.length, ...counts, notifications: sent, queued: quiet ? items.length : 0 };
  }

  // ---------- الأداة ----------
  app(now = Date.now(), full = false, origin = '') {
    const K = this.getMany(['settings', 'state', 'snap', 'watch', 'subs', 'taste', 'units']);
    const settings = mergeSettings(K.settings), state = K.state || {}, snap = K.snap || {}, taste = K.taste || {}, hidden = taste.h || {};
    // الدرجة بعد ذوقك (sc)، واللي طنّشته بينزل تحت مع المتطنّش
    const items = Object.values(snap).filter(it => settings.sites[it.site]).map(it => {
      const score = it.score ?? scoreOf({ hasHistory: !it.collecting, realDisc: it.real, shownDisc: it.shown, trusted: it.tr, rating: it.rating, peerGap: it.other && it.other.p > it.price ? (it.other.p - it.price) / it.other.p : 0 });
      const x = { ...it, score, sc: clampSc(score + tasteAdj(taste, it.cat)) };
      if (hidden[it.pid]) Object.assign(x, { v: 'ign', reason: 'انت طنّشته', hid: 1 });
      else if (it.vh && it.reason === 'انت طنّشته') Object.assign(x, { v: it.vh, reason: null });
      return x;
    });
    const stats = { hot: 0, good: 0, ign: 0 };
    for (const it of items) stats[it.v]++;
    const tracked = Object.values(state.tracked || {}).reduce((s, x) => s + x, 0);
    const sites = Object.fromEntries(Object.entries(state.sites || {}).filter(([k]) => SITE_NAMES[k]).map(([k, s]) => {
      const r = restUntil(s);
      if (r <= now) return [k, s];
      const p = cairoParts(r), h = p.hour % 12 || 12;
      return [k, { ...s, restUntil: r, reason: `${s.reason || 'منع'} — بنسيبه يرتاح لحد الساعة ${h}:${String(p.minute).padStart(2, '0')} ${p.hour < 12 ? 'الصبح' : 'بالليل'} ونرجعله لوحدنا` }];
    }));
    const units = Object.entries(K.units || {}).filter(() => settings.cats.grocery.on).sort((a, b) => b[1].at - a[1].at).map(([q, g]) => ({ q, ...g, list: g.list.filter(x => settings.sites[x.site] && !hidden[x.pid]) })).filter(g => g.list.length);
    const tasteSum = full ? { hidden: Object.keys(hidden).length, adj: Object.fromEntries(Object.keys(taste.c || {}).map(c => [c, tasteAdj(taste, c)]).filter(([, a]) => a)) } : null;
    return { now, settings, items, stats, lastRun: state.lastRun || null, sites, alarm: this.alarmInfo(origin, full), watch: (K.watch || []).filter(w => w.q || SITE_NAMES[w.site]), tracked, subs: (K.subs || []).length, subsGuest: (K.subs || []).filter(x => x.g).length, queued: (state.queue || []).length, units, taste: tasteSum };
  }
  // تفاصيل منتج: تاريخ سعره (أقل سعر في كل يوم) علشان الرسمة
  item(pid, now = Date.now()) {
    const it = (this.getMany(['snap']).snap || {})[pid];
    if (!it) return { ok: false, error: 'المنتج ده مبقاش في العروض' };
    const p = this.getHist([it.cat])[it.cat]?.p?.[pid], today = cairoDay(now);
    return { ok: true, pid, today, h: p ? (p.h || []).filter(([d]) => d >= today - 30) : [], S: p ? computeSummary(p.h, today) : null };
  }
  // ذوقك: طنّش منتج (أو رجّعه)، وفتحت منتج. بيتحفظ آخر 30 يوم بس
  taste(pid, act, now = Date.now()) {
    const K = this.getMany(['taste', 'snap']), taste = K.taste || {}, it = (K.snap || {})[pid], today = cairoDay(now);
    taste.h = taste.h || {}; taste.c = taste.c || {};
    if (act !== 'reset' && !it) return { ok: false, error: 'المنتج ده مبقاش في العروض' };
    if (act === 'reset') { taste.h = {}; taste.c = {}; }
    else {
      const c = taste.c[it.cat] = taste.c[it.cat] || { h: [], o: [] };
      if (act === 'hide' && !taste.h[pid]) { taste.h[pid] = today; c.h.push(today); }
      else if (act === 'unhide' && taste.h[pid]) { delete taste.h[pid]; c.h.pop(); }
      else if (act === 'open') { if (c.o.at(-1) === today && c.o.filter(d => d === today).length >= 4) return { ok: true }; c.o.push(today); }
    }
    for (const [k, d] of Object.entries(taste.h)) if (d < today - 30) delete taste.h[k];
    const hk = Object.keys(taste.h); if (hk.length > 300) hk.sort((a, b) => taste.h[a] - taste.h[b]).slice(0, hk.length - 300).forEach(k => delete taste.h[k]);
    for (const [k, c] of Object.entries(taste.c)) { c.h = c.h.filter(d => d >= today - 30).slice(-60); c.o = c.o.filter(d => d >= today - 30).slice(-60); if (!c.h.length && !c.o.length) delete taste.c[k]; }
    this.put('taste', taste);
    return { ok: true, taste: { hidden: Object.keys(taste.h).length, adj: Object.fromEntries(Object.keys(taste.c).map(c => [c, tasteAdj(taste, c)]).filter(([, a]) => a)) } };
  }
  saveSettings(b) {
    const s = mergeSettings(b);
    const num = x => (x === '' || x == null || !Number.isFinite(+x) || +x < 0) ? null : Math.round(+x);
    for (const c of Object.keys(s.cats)) { const v = s.cats[c]; s.cats[c] = { on: !!v.on, min: num(v.min), max: num(v.max) }; }
    for (const k of Object.keys(s.sites)) s.sites[k] = !!s.sites[k];
    s.minDisc = [10, 15, 20, 30].includes(+s.minDisc) ? +s.minDisc : 15;
    s.minRating = [3.5, 4, 4.5].includes(+s.minRating) ? +s.minRating : 4;
    s.trustedOnly = !!s.trustedOnly;
    const words = L => [...new Set((Array.isArray(L) ? L : []).map(w => String(w).trim().slice(0, 40)).filter(Boolean))].slice(0, 30);
    s.want = words(s.want); s.ban = words(s.ban);
    s.notify = { hotOnly: !!s.notify.hotOnly, quiet: !!s.notify.quiet, watch: !!s.notify.watch, digest: !!s.notify.digest, alerts: !!s.notify.alerts };
    this.put('settings', s);
    return { ok: true, settings: s };
  }
  addWatch(b) {
    if (b.q != null) {
      const q = String(b.q).replace(/\s+/g, ' ').trim().slice(0, 60), target = Math.round(+b.target);
      if (!normName(q).split(' ').some(w => w.length >= 2)) return { ok: false, error: 'اكتب اسم المنتج (زي: ايفون 15 برو)' };
      if (!(target > 0)) return { ok: false, error: 'اكتب السعر اللي عاوزه' };
      const watch = this.getMany(['watch']).watch || [];
      const ex = watch.find(w => w.q && normName(w.q) === normName(q));
      if (!ex && watch.length >= MAX_WATCH) return { ok: false, error: `أقصى حاجة ${MAX_WATCH} منتج` };
      if (ex) { ex.target = target; ex.notified = null; }
      else watch.push({ id: crypto.randomUUID().slice(0, 8), q, site: null, url: null, target, title: null, image: null, price: null, added: Date.now(), notified: null });
      this.put('watch', watch);
      return { ok: true, watch };
    }
    let u; try { u = new URL(String(b.url || '').trim()); } catch (e) { return { ok: false, error: 'اللينك ده مش مظبوط' }; }
    const host = u.hostname.replace(/^m\./, 'www.');
    let site = null, url = null;
    if (/(^|\.)amazon\.eg$/.test(host)) { const a = u.pathname.match(/\/(?:dp|gp\/product|gp\/aw\/d)\/([A-Z0-9]{10})/i); if (a) { site = 'amazon'; url = 'https://www.amazon.eg/dp/' + a[1].toUpperCase(); } }
    else if (/(^|\.)noon\.com$/.test(host) && /\/p\//.test(u.pathname)) { site = 'noon'; url = 'https://www.noon.com' + u.pathname.replace(/\/egypt-en\//, '/egypt-ar/'); }
    if (!site) return { ok: false, error: 'ألزق لينك صفحة منتج من أمازون مصر أو نون' };
    const target = Math.round(+b.target);
    if (!(target > 0)) return { ok: false, error: 'اكتب السعر اللي عاوزه' };
    const watch = this.getMany(['watch']).watch || [];
    if (watch.length >= MAX_WATCH) return { ok: false, error: `أقصى حاجة ${MAX_WATCH} منتج` };
    const ex = watch.find(w => w.url === url);
    if (ex) { ex.target = target; ex.notified = null; }
    else watch.push({ id: crypto.randomUUID().slice(0, 8), url, site, target, title: null, image: null, price: null, added: Date.now(), notified: null });
    this.put('watch', watch);
    return { ok: true, watch };
  }
  delWatch(id) {
    const watch = (this.getMany(['watch']).watch || []).filter(w => w.id !== id);
    this.put('watch', watch);
    return { ok: true, watch };
  }
  // guest: موبايل حد صاحب الأداة بعتله لينك الضيف (بيوصله نفس الإشعارات، ولينك الأداة فيه مفتاح الضيف بس)
  async subscribe(sub, origin, guest = false) {
    if (!sub || !pushOk(sub.endpoint, this.env) || !sub.keys?.p256dh || !sub.keys?.auth) return { ok: false, error: 'الاشتراك مش مظبوط' };
    let subs = (this.getMany(['subs']).subs || []).filter(x => x.endpoint !== sub.endpoint);
    subs.push({ endpoint: sub.endpoint, keys: { p256dh: String(sub.keys.p256dh).slice(0, 200), auth: String(sub.keys.auth).slice(0, 60) }, ...(guest ? { g: 1 } : {}) });
    // آخر 10 موبايلات لصاحب الأداة وآخر 20 للضيوف (الضيوف ميزقّوش موبايله برّه)
    subs = [...subs.filter(x => !x.g).slice(-10), ...subs.filter(x => x.g).slice(-20)];
    this.put('subs', subs);
    return this.testPush(origin, sub.endpoint);
  }
  async unsubscribe(endpoint) {
    const subs = (this.getMany(['subs']).subs || []).filter(x => x.endpoint !== endpoint);
    this.put('subs', subs);
    return { ok: true };
  }
  async testPush(origin, only) {
    let subs = this.getMany(['subs']).subs || [];
    const target = only ? subs.filter(s => s.endpoint === only) : subs;
    const r = await pushSend(this.env, target, { title: '📡 رادار العروض شغال', body: 'ده إشعار تجربة. أول ما يظهر عرض يستاهل هيوصلك هنا.', app: origin, tag: 'test' });
    if (r.subs.length !== target.length) { const dead = new Set(target.filter(s => !r.subs.includes(s)).map(s => s.endpoint)); subs = subs.filter(s => !dead.has(s.endpoint)); this.put('subs', subs); }
    return { ok: true, sent: r.sent };
  }
  // مفتاح مؤقت (ربع ساعة) للتصوير من GitHub Actions، بيشوف بس ومبيعدّلش
  // ---------- المنبّه ----------
  alarmInfo(origin, full) {
    const gh = this.getMany(['gh']).gh;
    if (!full) return { on: !!gh?.token };
    const [owner] = String(this.env.REPO || '').split('/');
    const tokenUrl = 'https://github.com/settings/personal-access-tokens/new?' + new URLSearchParams({ name: 'radar-alarm', description: 'رادار العروض: المنبّه بيشغّل اللفّة كل نص ساعة', target_name: owner, expires_in: '366', actions: 'write' });
    return { on: !!gh?.token, url: gh?.tick ? origin + '/api/tick?t=' + gh.tick : null, last: gh?.last || null, tickAt: gh?.tickAt || null, tokenUrl };
  }
  async saveGh(token, origin) {
    token = String(token || '').trim();
    if (!/^(github_pat_|ghp_)[A-Za-z0-9_]{20,}$/.test(token)) return { ok: false, error: 'ده مش شكل مفتاح GitHub (المفروض يبدأ بـ github_pat_)' };
    let r;
    try { r = await fetch(`${ghApi(this.env)}/repos/${this.env.REPO}/actions/workflows/scan.yml`, { headers: ghHeaders(token) }); } catch (e) { return { ok: false, error: 'GitHub مردّش، جرّب تاني' }; }
    if (!r.ok) return { ok: false, error: ghErr(r.status) };
    const old = this.getMany(['gh']).gh || {};
    this.put('gh', { token, tick: old.tick || crypto.randomUUID().replace(/-/g, ''), savedAt: Date.now(), last: null });
    const first = await this.dispatch(Date.now());   // بيجرّب المفتاح بجد: لو مفيش لفّة قريبة بيبدأ واحدة دلوقتي
    return { ok: true, first, alarm: this.alarmInfo(origin, true) };
  }
  delGh(origin) { this.sql.exec('DELETE FROM kv WHERE k = ?', 'gh'); return { ok: true, alarm: this.alarmInfo(origin, true) }; }
  async tick(t, now = Date.now(), origin = '') {
    const gh = this.getMany(['gh']).gh;
    if (!gh?.tick || !gh.token || !same(String(t || ''), gh.tick)) return { ok: false };
    gh.tickAt = now; this.put('gh', gh);   // بيتحفظ علشان يبان في الأداة (كتابة صغيرة كل 10 دقايق)
    // اللفّات واقفة (لا البيت ولا GitHub بعتوا حاجة من ساعتين ونص): تنبيه لصاحب الأداة مرة واحدة
    const { state, settings: s0, subs } = this.getMany(['state', 'settings', 'subs']), settings = mergeSettings(s0);
    if (state?.lastRun && now - state.lastRun.at >= STALL_MS && !state.stall && settings.notify.alerts && !(settings.notify.quiet && cairoParts(now).hour < 8)) {
      state.stall = now; this.put('state', state);
      await pushSend(this.env, (subs || []).filter(x => !x.g), { title: '⏸️ اللفّات واقفة', body: `آخر أسعار وصلت ${clockAr(state.lastRun.at)}. لو كمبيوتر البيت مقفول شغّله، وأنا هفضل أحاول من GitHub.`, app: origin, tag: 'stall' });
    }
    return this.dispatch(now);
  }
  async dispatch(now) {
    const { gh, state: st0 } = this.getMany(['gh', 'state']), state = st0 || {};
    if (!gh?.token) return { ok: false, msg: 'مفيش مفتاح GitHub' };
    if (state.lastHome && now - state.lastHome < 90 * 60e3) return { ok: true, skip: 'كمبيوتر البيت شغال' };
    if (state.lastRun && now - state.lastRun.at < 25 * 60e3) return { ok: true, skip: 'آخر لفّة كانت من أقل من 25 دقيقة' };
    if (state.pending && now - state.pending < PENDING_MS) return { ok: true, skip: 'فيه لفّة لسه بادية' };
    // بنحجز قبل ما نكلم GitHub علشان خبطتين ورا بعض ميشغّلوش لفّتين
    state.pending = now; this.put('state', state);
    let ok = false, msg = null;
    try {
      const r = await fetch(`${ghApi(this.env)}/repos/${this.env.REPO}/actions/workflows/scan.yml/dispatches`, { method: 'POST', headers: { ...ghHeaders(gh.token), 'content-type': 'application/json' }, body: JSON.stringify({ ref: 'main' }) });
      ok = r.ok; if (!ok) msg = ghErr(r.status);
    } catch (e) { msg = 'GitHub مردّش'; }
    const K = this.getMany(['gh', 'state']);   // ممكن حاجة اتغيرت وإحنا مستنيين GitHub
    if (!ok && K.state) { delete K.state.pending; this.put('state', K.state); }
    if (K.gh) { K.gh.last = { at: now, ok, msg }; this.put('gh', K.gh); }
    return { ok: true, dispatched: ok, msg };
  }
  viewKey() {
    const k = crypto.randomUUID().replace(/-/g, '');
    this.put('viewkey', { k, exp: Date.now() + 15 * 60e3 });
    return { ok: true, k };
  }
  checkView(k) { const v = this.getMany(['viewkey']).viewkey; return !!(v && v.exp > Date.now() && same(v.k, k)); }
}

// ---------- الطلبات ----------
const MANIFEST = key => ({
  name: 'رادار العروض', short_name: 'رادار العروض', lang: 'ar', dir: 'rtl',
  start_url: key ? '/?k=' + encodeURIComponent(key) : '/', scope: '/', display: 'standalone',
  description: 'بيلف على المواقع ويطلّعلك العروض الحقيقية بس',
  background_color: '#0f1115', theme_color: '#0f1115',
  icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png' }, { src: '/icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }],
});

export default {
  async fetch(req, env) {
    const url = new URL(req.url), path = url.pathname;
    const db = env.DB.get(env.DB.idFromName('main'));
    const key = url.searchParams.get('k') || req.headers.get('x-key') || '';
    const full = !!env.APP_KEY && same(key, env.APP_KEY);
    // لينك الضيف (GUEST_KEY): يشوف العروض ويفعّل الإشعارات على موبايله بس، ومبيغيّرش أي حاجة
    const guest = !full && !!env.GUEST_KEY && same(key, env.GUEST_KEY);

    if (path === '/manifest.webmanifest') return new Response(JSON.stringify(MANIFEST(full || guest ? key : '')), { headers: { 'content-type': 'application/manifest+json; charset=utf-8', 'cache-control': 'no-store' } });

    // اللفّة (GitHub Actions)
    if (path.startsWith('/api/run/')) {
      const auth = req.headers.get('authorization') || '';
      let ok = false, src = 'github';
      const wf = path === '/api/run/viewkey' ? ['shots.yml'] : path === '/api/run/page' ? ['scan.yml', 'probe.yml'] : ['scan.yml'];
      if (auth.startsWith('Bearer ')) ok = await oidcOk(auth.slice(7), env, wf);
      else if (auth.startsWith('Secret ') && env.RUN_SECRET) { ok = same(auth.slice(7), env.RUN_SECRET); src = 'home'; }
      if (!ok) return json({ ok: false, error: 'unauthorized' }, 401);
      if (path === '/api/run/page') return getSitePage(url.searchParams.get('u') || '');
      if (path === '/api/run/plan') return json(await db.plan(src, { force: url.searchParams.get('force') === '1', check: url.searchParams.get('check') === '1', known: url.searchParams.get('sites') ? url.searchParams.get('sites').split(',') : null, now: (env.PUSH_TEST && +url.searchParams.get('now')) || Date.now() }));   // now للاختبار بس
      if (path === '/api/run/report' && req.method === 'POST') return json(await db.report(await req.json(), url.origin, src));
      if (path === '/api/run/viewkey' && req.method === 'POST') return json(await db.viewKey());
      return json({ ok: false }, 404);
    }

    // المنبّه (cron-job.org): لينك بمفتاح خاص بيه بس، ومبيعملش حاجة غير إنه يشغّل لفّة لو جه ميعادها
    if (path === '/api/tick') { const r = await db.tick(url.searchParams.get('t'), (env.PUSH_TEST && +url.searchParams.get('now')) || Date.now(), url.origin); return json(r, r.ok ? 200 : 401); }

    if (path.startsWith('/api/')) {
      const view = !full && !guest && key && await db.checkView(key);
      if (!full && !guest && !view) return json({ ok: false, error: 'المفتاح غلط' }, 401);
      if (path === '/api/app' && req.method === 'GET') return json({ ok: true, vapid: env.VAPID_PUB || null, readOnly: !full, guest, share: full && env.GUEST_KEY ? url.origin + '/?k=' + encodeURIComponent(env.GUEST_KEY) : null, ...(await db.app((env.PUSH_TEST && +url.searchParams.get('now')) || Date.now(), full, url.origin)) });   // now للاختبار بس
      if (path === '/api/item' && req.method === 'GET') return json(await db.item(String(url.searchParams.get('pid') || ''), (env.PUSH_TEST && +url.searchParams.get('now')) || Date.now()));   // now للاختبار بس
      if (guest && req.method === 'POST') {
        // الضيف: الإشعارات على موبايله هو بس
        const b = await req.json().catch(() => ({}));
        if (path === '/api/subscribe') return json(await db.subscribe(b.sub, url.origin, true));
        if (path === '/api/unsubscribe') return json(await db.unsubscribe(String(b.endpoint || '')));
        if (path === '/api/test-push' && b.endpoint) return json(await db.testPush(url.origin, String(b.endpoint)));
      }
      if (!full || req.method !== 'POST') return json({ ok: false, error: 'مش مسموح' }, 403);
      const b = await req.json().catch(() => ({}));
      if (path === '/api/settings') return json(await db.saveSettings(b));
      if (path === '/api/watch') return json(await db.addWatch(b));
      if (path === '/api/alarm') return json(await db.saveGh(b.token, url.origin));
      if (path === '/api/alarm/delete') return json(await db.delGh(url.origin));
      if (path === '/api/watch/delete') return json(await db.delWatch(String(b.id || '')));
      if (path === '/api/taste') return json(await db.taste(String(b.pid || ''), ['hide', 'unhide', 'open', 'reset'].includes(b.act) ? b.act : 'open'));
      if (path === '/api/subscribe') return json(await db.subscribe(b.sub, url.origin));
      if (path === '/api/unsubscribe') return json(await db.unsubscribe(String(b.endpoint || '')));
      if (path === '/api/test-push') return json(await db.testPush(url.origin));
      return json({ ok: false }, 404);
    }
    return env.ASSETS.fetch(req);
  },
};
