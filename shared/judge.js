// الحكم على العرض: بالأرقام بس، من غير AI ومن غير تخمين.
// الملف ده مشترك بين اللفّة (scraper) والـ Worker، وعليه اختبارات بأرقام محسوبة باليد في test/judge.test.js

export const SITE_NAMES = { amazon: 'أمازون', noon: 'نون', jumia: 'جوميا', btech: 'بي تك', carrefour: 'كارفور' };
export const TRUSTED_LABEL = { amazon: 'أمازون نفسه', noon: 'noon express', jumia: 'جوميا إكسبريس', btech: 'بي تك نفسه', carrefour: 'كارفور نفسه' };
// مواقع بتتقرا من كمبيوتر البيت بس (بتطلّع تحدي «Just a moment» لأي سيرفر)
export const HOME_ONLY = new Set(['jumia']);

// ---------- الوقت بتوقيت القاهرة ----------
export function cairoParts(ts = Date.now()) {
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const p = Object.fromEntries(f.formatToParts(new Date(ts)).map(x => [x.type, x.value]));
  return { y: +p.year, m: +p.month, d: +p.day, hour: +p.hour, minute: +p.minute };
}
// رقم اليوم (عدد الأيام من 1970) بتوقيت القاهرة
export function cairoDay(ts = Date.now()) {
  const p = cairoParts(ts);
  return Math.floor(Date.UTC(p.y, p.m - 1, p.d) / 864e5);
}

// ---------- كود الموديل والمساحة من اسم المنتج ----------
const UNIT = /^\d+(GB|TB|MB|MAH|W|WH|HZ|KHZ|MP|K|P|G|GEN|INCH|IN|CM|MM|ML|L|LTR|KG|GM|V|MS|NITS|RPM|BTU|HP|PCS|PC|X|D|M|FT|A|OZ|CC|DB)$/;
const NOT_MODEL = [
  /^(RTX|GTX|RX|MX|GT)-?\d{3,4}/, /^I[3579]-?\d{3,5}[A-Z]{0,2}$/, /^\d{4,5}[A-Z]{1,2}$/, /^(R|RYZEN)[3579]-?\d*/,
  /^(LP)?DDR\d/, /^GEN\d/, /^PCIE/, /^NVME/, /^WI-?FI/, /^BT\d/, /^USB/, /^HDMI/, /^IP[X\d]\d$/, /^QI\d?$/, /^TYPE-?C/, /^MAGSAFE/,
  /^ANC\d*/, /^FHD/, /^UHD/, /^QLED/, /^OLED/, /^A\d{2}$/, /^M\d$/, /^S\d{2}$/, /^20\d{2}[A-Z]?$/,
  // حاجات مكتوبة في أسامي منتجات كتير مختلفة (مش موديل): دقة الشاشة 1920X1080، ويندوز WIN11، HDR10، معالجات (N5100، CORE5، ULTRA7، HELIO-G99)، سرعة راوتر AX3000، شحن PD20W
  /^\d{3,4}X\d{3,4}$/, /^WIN(DOWS)?-?\d+/, /^HDR\d+/, /^N\d{3,4}$/, /^J\d{4}$/, /^CORE-?\d/, /^ULTRA-?\d/, /^HELIO/, /^DIMENSITY/, /^SNAPDRAGON/, /^A[CX]\d{3,5}$/, /^PD\d+W?$/,
  /^[UR]?\d{1,2}-\d{3,5}[A-Z]{0,2}$/,   // معالج مكتوب «ألترا 7-155U» أو «U7-155H»
];
// المعالج (للابتوب): لو الاتنين مكتوب فيهم معالج ومختلف يبقوا مش نفس المنتج حتى لو نفس كود الموديل
const CPU = /^(?:(?:I|R|U|RYZEN|ULTRA|CORE)?\d{1,2}-)?(\d{3,5}(?:U|H|HS|HX|HK|P|K|KF|F|G\d))$/;
function isModelCode(tok) {
  if (tok.length < 5) return false;
  if (!/[A-Z]/.test(tok) || !/\d/.test(tok)) return false;
  if ((tok.match(/\d/g) || []).length < 2) return false;
  if (UNIT.test(tok)) return false;
  return !NOT_MODEL.some(r => r.test(tok));
}
export function extractModel(title) {
  const t = String(title || '').toUpperCase().replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  const toks = t.split(/[^A-Z0-9-]+/).map(x => x.replace(/^-+|-+$/g, '')).filter(Boolean);
  const codes = [...new Set(toks.filter(isModelCode))];
  const cpu = [...new Set(toks.map(x => (CPU.exec(x) || [])[1]).filter(Boolean))];
  // المساحة: أكبر رقم جيجا/تيرا مكتوب (الرامات أصغر منها)
  let storage = null;
  const re = /(\d+(?:\.\d+)?)\s*(GB|TB|جيجا|جيجابايت|تيرا|تيرابايت)(?![A-Z])/gi;
  let m;
  while ((m = re.exec(t))) {
    const gb = parseFloat(m[1]) * (/T|تيرا/i.test(m[2]) ? 1024 : 1);
    if (gb >= 16 && (storage == null || gb > storage)) storage = gb;
  }
  return { codes, storage, cpu };
}
// مطابقة دقيقة: كود موديل مشترك، ونفس المساحة (لو مكتوبة في واحد لازم تبقى مكتوبة ونفس الرقم في التاني)، ولو الاتنين مكتوب فيهم معالج لازم يبقى نفسه
export function sameModel(a, b) {
  if (!a || !b || !a.codes?.length || !b.codes?.length) return false;
  if ((a.storage ?? null) !== (b.storage ?? null)) return false;
  if (a.cpu?.length && b.cpu?.length && !a.cpu.some(c => b.cpu.includes(c))) return false;
  return a.codes.some(c => b.codes.includes(c));
}

// ---------- ملخص 30 يوم (بيتحسب مرة في اليوم) ----------
// h = [[day, أقل سعر في اليوم], ...]
export function computeSummary(h, today) {
  const past = (h || []).filter(([d]) => d < today && d >= today - 30).sort((a, b) => a[0] - b[0]);
  if (!past.length) return null;
  const prices = past.map(x => x[1]);
  const S = {
    n: past.length,
    min: Math.min(...prices),
    max: Math.max(...prices),
    avg: Math.round(prices.reduce((s, x) => s + x, 0) / prices.length),
    first: past[0][0],
    pre: null, hikeTo: null,
  };
  // السعر علي في الأسبوعين اللي قبل النهارده؟ بنقارن بالسعر اللي كان قبلها (الوسيط بتاع الفترة اللي قبل الأسبوعين)
  const before = past.filter(([d]) => d < today - 14).map(x => x[1]).sort((a, b) => a - b);
  const last14 = past.filter(([d]) => d >= today - 14).map(x => x[1]);
  if (before.length >= 3 && last14.length) {
    const mid = before.length >> 1;
    const pre = before.length % 2 ? before[mid] : Math.round((before[mid - 1] + before[mid]) / 2);
    const top = Math.max(...last14);
    if (top >= pre * 1.05) { S.pre = pre; S.hikeTo = top; }
  }
  return S;
}

// ---------- الإعدادات الافتراضية ----------
export const CATEGORIES = [
  ['phones', 'موبايلات وتابلت'], ['laptops', 'لابتوب وكمبيوتر'], ['audio', 'سماعات وساعات ذكية'], ['kitchen', 'أجهزة المطبخ'],
  ['grocery', 'سوبر ماركت'], ['appliances', 'أجهزة كبيرة (تلاجة/غسالة/تكييف)'], ['tv', 'تلفزيونات'], ['beauty', 'عناية وتجميل وبرفانات'],
  ['fashion', 'ملابس وأحذية'], ['gaming', 'بلايستيشن وألعاب'], ['home', 'البيت والمفروشات'], ['kids', 'أطفال'], ['sports', 'رياضة'],
];
export function defaultSettings() {
  return {
    sites: { amazon: true, noon: true, jumia: true, btech: true, carrefour: true },
    cats: Object.fromEntries(CATEGORIES.map(([k]) => [k, { on: true, min: null, max: null }])),
    minDisc: 15, minRating: 4, trustedOnly: false,
    want: [], ban: ['جراب', 'اسكرينة', 'كابل', 'مستعمل'],
    notify: { hotOnly: true, quiet: true, watch: true },
  };
}
export function mergeSettings(s) {
  const d = defaultSettings();
  if (!s || typeof s !== 'object') return d;
  // المواقع اللي بنقرا منها بس (أي موقع قديم متخزن في الإعدادات ومش في القايمة بيتشال، والجديد بيبدأ شغال)
  const sites = Object.fromEntries(Object.keys(d.sites).map(k => [k, (s.sites || {})[k] ?? d.sites[k]]));
  const o = { ...d, ...s, sites, notify: { ...d.notify, ...(s.notify || {}) }, cats: { ...d.cats } };
  for (const k of Object.keys(d.cats)) o.cats[k] = { ...d.cats[k], ...((s.cats || {})[k] || {}) };
  return o;
}

// الكلمات المتطنّشة الافتراضية ليها مرادفات إنجليزي علشان أسامي المنتجات بتيجي بالاتنين
const SYNONYMS = {
  'جراب': ['case', 'cover', 'كفر', 'جراب'], 'اسكرينة': ['screen protector', 'tempered glass', 'اسكرينة', 'سكرينة', 'واقي شاشة', 'لاصقة حماية'],
  'كابل': ['cable', 'كابل', 'كيبل', 'وصلة'], 'مستعمل': ['used', 'renewed', 'refurbished', 'مستعمل', 'مجدد'],
};
const norm = s => String(s || '').toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
export function bannedWord(title, ban) {
  const t = norm(title);
  for (const w of ban || []) {
    const alts = SYNONYMS[w.trim()] || [w];
    for (const a of alts) {
      const n = norm(a).trim();
      if (!n) continue;
      const re = /^[a-z0-9 ]+$/.test(n) ? new RegExp('(^|[^a-z])' + n.replace(/ /g, '\\s+') + '([^a-z]|$)') : null;
      if (re ? re.test(t) : t.includes(n)) return w;
    }
  }
  return null;
}

export const fmt = n => Math.round(n).toLocaleString('en-US');
// "من 3 أيام" / "من 12 يوم" / "من يومين"
export const daysAr = n => n === 1 ? 'يوم' : n === 2 ? 'يومين' : n <= 10 ? `${n} أيام` : `${n} يوم`;
const pct = x => Math.round(x * 100);

// ---------- الحكم ----------
// obs: {pid, site, cat, title, price, was, inStock, rating, trusted (true/false/null), model}
// S: ملخص 30 يوم (أو null)، h: تاريخ الأسعار اليومي، peers: نفس الموديل في مواقع تانية [{site, price, trusted}]
// بيرجع {verdict: 'hot' | 'good' | 'ignored' | 'none', why: [...], reason, collecting, realDisc, shownDisc}
export function judge(obs, S, h, peers, settings, today, catCfg) {
  const d = (settings.minDisc || 15) / 100;
  const price = obs.price;
  const shownDisc = obs.was && obs.was > price ? (obs.was - price) / obs.was : 0;
  const hasHistory = !!(S && S.n >= 3);
  const why = [];
  let hot = false, good = false;

  let ref = null, realDisc = null, inflated = false;
  if (hasHistory) {
    ref = S.pre != null ? Math.min(S.avg, S.pre) : S.avg;
    realDisc = Math.max(0, (ref - price) / ref);
    if (price < S.min && price <= ref * (1 - d)) hot = true;
    else if (price <= ref * (1 - d / 2)) good = true;
    inflated = !!(obs.was && obs.was > price && (obs.was > S.max || S.pre != null));
  }

  // المقارنة بين المواقع (نفس الموديل بالظبط)
  const others = (peers || []).filter(p => p.site !== obs.site && p.price > 0);
  let cheapestOther = null;
  for (const p of others) if (!cheapestOther || p.price < cheapestOther.price) cheapestOther = p;
  if (cheapestOther) {
    if (obs.trusted === true && price <= cheapestOther.price * 0.9) hot = true;
    else if (price < cheapestOther.price && !hot) good = true;
  }
  if (hot) good = false;

  // ليه يستاهل
  if (hasHistory) {
    if (price < S.min) {
      const lower = (h || []).filter(([dd, p]) => dd < today && p <= price).map(x => x[0]);
      const since = lower.length ? today - Math.max(...lower) : today - S.first;
      if (since > 0) why.push(`✔ أرخص سعر من ${daysAr(since)}`);
    }
    if (realDisc >= 0.01) why.push(`✔ أقل من ${S.pre != null ? 'السعر اللي كان قبل ما يعلى' : 'متوسط الشهر'} (${fmt(ref)} ج) بـ ${pct(realDisc)}%`);
  }
  if (cheapestOther && price < cheapestOther.price) why.push(`✔ أرخص من ${SITE_NAMES[cheapestOther.site]} بـ ${fmt(cheapestOther.price - price)} ج`);
  if (obs.trusted === true) why.push(`✔ بايع موثوق (${TRUSTED_LABEL[obs.site]})${obs.rating ? ' ⭐' + obs.rating : ''}`);
  else if (obs.rating) why.push(`⭐ ${obs.rating}${obs.count ? ` (${fmt(obs.count)} تقييم)` : ''}`);
  if (inflated && shownDisc > 0) why.push(`⚠ الخصم اللي الموقع كاتبه (${pct(shownDisc)}%) مبالغ فيه والحقيقي ${pct(realDisc)}%`);
  if (!hasHistory) why.push('📊 لسه بنجمع سعره');

  const looksLikeOffer = hot || good || shownDisc >= d;
  const base = { why, realDisc, shownDisc, collecting: !hasHistory, ref };
  if (!looksLikeOffer) return { ...base, verdict: 'none' };

  // الفلاتر (اللي يقع فيها بيتطنّش ويتسجل السبب)
  const ignore = reason => ({ ...base, verdict: 'ignored', reason });
  if (obs.inStock === false) return ignore('مش موجود في المخزن');
  const bw = bannedWord(obs.title, settings.ban);
  if (bw) return ignore(`فيه كلمة متطنّشة: «${bw}»`);
  if (catCfg) {
    if (catCfg.min != null && price < catCfg.min) return ignore(`أرخص من أقل سعر حاطه للقسم (${fmt(catCfg.min)} ج)`);
    if (catCfg.max != null && price > catCfg.max) return ignore(`أغلى من أعلى سعر حاطه للقسم (${fmt(catCfg.max)} ج)`);
  }
  if (settings.trustedOnly && obs.trusted !== true) return ignore(obs.trusted === false ? 'البايع مش موثوق' : 'معرفناش البايع مين (والإعداد «بايع موثوق بس» شغال)');
  if (obs.rating != null && obs.rating < settings.minRating) return ignore(`التقييم ⭐${obs.rating} أقل من ⭐${settings.minRating}`);

  if (hot) return { ...base, verdict: 'hot' };
  if (good) return { ...base, verdict: 'good' };

  // الموقع كاتب خصم بس الأرقام بتقول غير كده
  if (hasHistory) {
    if (S.pre != null) return ignore(`خصم وهمي: السعر علي من ${fmt(S.pre)} لـ ${fmt(S.hikeTo)} ج في الأسبوعين اللي فاتوا، والسعر دلوقتي ${fmt(price)} ج (خصم حقيقي ${pct(realDisc)}% بس)`);
    if (obs.was > S.max) return ignore(`خصم وهمي: السعر المشطوب ${fmt(obs.was)} ج وعمرنا ما شفناه أعلى من ${fmt(S.max)} ج (الحقيقي ${pct(realDisc)}%)`);
    return ignore(`خصم وهمي: الموقع كاتب ${pct(shownDisc)}% بس السعر ده عادي (متوسط الشهر ${fmt(S.avg)} ج، الحقيقي ${pct(realDisc)}%)`);
  }
  return { ...base, verdict: 'none' };
}
