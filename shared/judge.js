// الحكم على العرض: بالأرقام بس، من غير AI ومن غير تخمين.
// الملف ده مشترك بين اللفّة (scraper) والـ Worker، وعليه اختبارات بأرقام محسوبة باليد في test/judge.test.js

export const SITE_NAMES = { amazon: 'أمازون', noon: 'نون', jumia: 'جوميا', btech: 'بي تك', carrefour: 'كارفور', raya: 'راية', twob: '2B', dream: 'دريم 2000' };
export const TRUSTED_LABEL = { amazon: 'أمازون نفسه', noon: 'noon express', jumia: 'جوميا إكسبريس', btech: 'بي تك نفسه', carrefour: 'كارفور نفسه', raya: 'راية نفسها', twob: '2B نفسها', dream: 'دريم نفسه' };
// مواقع بتتقرا من كمبيوتر البيت بس (بتطلّع تحدي «Just a moment» لأي سيرفر)
export const HOME_ONLY = new Set(['jumia', 'twob']);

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
  const out = { codes, storage, cpu };
  // إكسسوار (ريموت، جراب، «بديل لـ»...) عمره ما يبقى نفس الجهاز حتى لو كاتب نفس كود الموديل
  if (accessoryLike(title)) out.a = 1;
  // الموبايلات أغلبها مكتوب من غير كود موديل («سامسونج جالاكسي A55 256 جيجا»): بنطلّع اسمها (phoneKey)
  const pk = phoneKey(title, storage);
  if (pk) { out.k = pk.k; if (pk.r) out.r = pk.r; }
  return out;
}
// مطابقة دقيقة: كود موديل مشترك، ونفس المساحة (لو مكتوبة في واحد لازم تبقى مكتوبة ونفس الرقم في التاني)، ولو الاتنين مكتوب فيهم معالج لازم يبقى نفسه.
// أو (للموبايلات) نفس اسم الموبايل بالظبط ونفس المساحة، والرامات نفسها لو الاتنين كاتبينها.
// بترجع 'code' أو 'name' (مطابقة بالاسم: الـ Worker بيرفضها لو السعرين بعاد عن بعض أوي) أو false
export function sameModel(a, b) {
  if (!a || !b) return false;
  if (!!a.a !== !!b.a) return false;
  if (a.codes?.length && b.codes?.length && (a.storage ?? null) === (b.storage ?? null)
    && !(a.cpu?.length && b.cpu?.length && !a.cpu.some(c => b.cpu.includes(c)))
    && a.codes.some(c => b.codes.includes(c))) return 'code';
  if (a.k && b.k && a.k === b.k && (a.r == null || b.r == null || a.r === b.r)) return 'name';
  return false;
}

// ---------- اسم الموبايل (من غير كود موديل) ----------
// بنترجم الكلام العربي للإنجليزي، ونطلّع: الماركة/السلسلة + رقم الموديل + النوع (برو/ماكس/الترا...) + 5G + المساحة.
// لازم المساحة تبقى مكتوبة (الإكسسوارات زي الجراب مبيبقاش فيها مساحة)، وأي اسم فيه كلمة إكسسوار مبيطلعلوش اسم.
const AR_EN = [
  [/سامسونج|سامسونغ/g, 'samsung'], [/جالاكسي|جالكسي|غالاكسي|جلاكسي/g, 'galaxy'], [/(ا|آ)يفون/g, 'iphone'], [/(ا|أ)بل/g, 'apple'],
  [/شاومي|شاومى|شياومي/g, 'xiaomi'], [/ريدمي|ريدمى|ردمي/g, 'redmi'], [/بوكو/g, 'poco'], [/(ا|أ)وبو/g, 'oppo'], [/رينو/g, 'reno'],
  [/ريلمي|ريلمى/g, 'realme'], [/هونر|هونور/g, 'honor'], [/هواوي|هواوى/g, 'huawei'], [/(ا|إ)نفينكس|انفنكس/g, 'infinix'], [/تكنو|تيكنو/g, 'tecno'],
  [/فيفو/g, 'vivo'], [/نوت|نووت/g, 'note'], [/برو/g, 'pro'], [/ماكس/g, 'max'], [/(ا|أ)لترا|الترا/g, 'ultra'], [/بلس/g, 'plus'], [/لايت/g, 'lite'],
  [/ميني/g, 'mini'], [/سبارك/g, 'spark'], [/كامون/g, 'camon'], [/هوت/g, 'hot'], [/نوفا/g, 'nova'],
];
export function normName(title) {
  let t = String(title || '').toLowerCase().replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
  for (const [re, en] of AR_EN) t = t.replace(re, ' ' + en + ' ');
  return t.replace(/\+/g, ' plus ').replace(/([a-z])(\d)/g, '$1 $2').replace(/(\d)(gb|tb|g\b)/g, '$1 $2').replace(/[^a-z0-9.\u0600-\u06ff]+/g, ' ').replace(/\s+/g, ' ').trim();
}
const ACCESSORY = /(جراب|كفر|اسكرينه|سكرينه|واقي|لاصق|شاحن|كابل|كيبل|حامل|ستاند|عدسه|سير|حافظه|\b(case|cover|protector|glass|charger|cable|holder|stand|strap|lens|skin|film|adapter|for)\b)/;
const FAMILY = 'iphone|galaxy|redmi|poco|reno|realme|honor|nova|infinix|tecno|vivo|oneplus|pixel|nokia|moto';
const SERIES = 'note|hot|spark|camon|pova|smart|zero|find|magic|narzo|gt|x|z flip|z fold|flip|fold|y|v|a|c|f|s|m|k';
const VARIANT = ['pro max', 'pro plus', 'pro', 'ultra', 'plus', 'max', 'lite', 'mini', 'fe', 'neo', 'prime'];
export function phoneKey(title, storage) {
  if (!storage) return null;
  const t = normName(title);
  if (ACCESSORY.test(t) || /\b(tab|pad|ipad|watch|buds|band)\b/.test(t)) return null;
  const m = new RegExp(`\\b(${FAMILY})\\b(?: (?:galaxy|${FAMILY}))?(?: (${SERIES}))? ?\\b(\\d{1,3})\\b((?: (?:${VARIANT.join('|')})\\b)*)`).exec(t);
  if (!m) return null;
  // بعد الاسم حرف أو حرفين إنجليزي مش معروفين (Reno 11 «F»، Honor 200 «AI») = موبايل تاني ممكن نغلط فيه، فمنطلّعلوش اسم
  const next = t.slice(m.index + m[0].length).trim().split(' ')[0] || '';
  if (/^[a-z]{1,2}$/.test(next) && next !== 'g') return null;
  let fam = m[1], ser = m[2] || '';
  // «A 55» و«note 13» و«15»: لو السلسلة حرف واحد بنلزقه في الرقم (galaxy a55)
  const num = (ser.length === 1 ? ser : (ser ? ser + ' ' : '')) + m[3];
  const variant = (m[4] || '').trim().replace(/\bpro plus\b/, 'pro+').replace(/\bplus\b/, '+');
  const g5 = /\b5 ?g\b/.test(t) ? ' 5g' : '';
  const ram = (() => { const r = /(?:رام|ram|ذاكره)\s*(\d{1,2})\s*(?:gb|جيجا)?|(\d{1,2})\s*(?:gb|جيجا)\s*(?:رام|ram)/.exec(t); const v = r ? +(r[1] || r[2]) : null; return v && v <= 24 ? v : null; })();
  return { k: `${fam} ${num}${variant ? ' ' + variant : ''}${g5}|${storage}`, r: ram };
}
// كل محل بيكتب الحاجة بطريقته: «8 كيلو» و«8 كجم» و«8kg»، «توشيبا» و«Toshiba»، «سماعات» و«سماعة»، «تلاجة» و«ثلاجة».
// بنوحّدهم قبل المطابقة بس (normName نفسه مبيتغيّرش علشان أسامي الموبايلات المتخزنة)
const MATCH_SYN = [
  [/(?<=\d) ?(?:كيلو ?جرام|كيلوجرام|كيلو|كجم|كج|كغ|kgs?|kilo)(?![a-z\u0600-\u06ff])/g, ' kg'], [/(?<=\d) ?(?:لتر|ليتر|ltrs?|lt|liters?|litres?|l)(?![a-z\u0600-\u06ff])/g, ' ltr'],
  [/(?<=\d) ?(?:بوصه|انش|inch(?:es)?|in)(?![a-z\u0600-\u06ff])/g, ' inch'], [/(?<=\d) ?(?:حصان|hp)(?![a-z\u0600-\u06ff])/g, ' hp'],
  [/توشيبا/g, 'toshiba'], [/سوني/g, 'sony'], [/(?:ال|إل|ا ل) ?جي(?![\u0600-\u06ff])/g, 'lg'], [/شارب/g, 'sharp'], [/فيليبس|فلبس|فيلبس/g, 'philips'], [/براون/g, 'braun'],
  [/تيفال/g, 'tefal'], [/كينوود/g, 'kenwood'], [/مولينكس/g, 'moulinex'], [/بيكو/g, 'beko'], [/هاير/g, 'haier'], [/فريش/g, 'fresh'], [/زانوسي/g, 'zanussi'],
  [/(?:ا|أ)ريستون/g, 'ariston'], [/بوش/g, 'bosch'], [/ديل(?![\u0600-\u06ff])/g, 'dell'], [/لينوفو/g, 'lenovo'], [/(?:ا|أ)سوس/g, 'asus'], [/(?:ا|أ)يسر/g, 'acer'],
  [/جي بي (?:ا|إ)ل/g, 'jbl'], [/(?:ا|أ)نكر/g, 'anker'], [/تورنيدو/g, 'tornado'], [/يونيون (?:ا|إ)ير/g, 'unionaire'], [/كريازي/g, 'kiriazi'], [/باناسونيك/g, 'panasonic'],
  [/هايسنس/g, 'hisense'], [/نوكيا/g, 'nokia'], [/ديلونجي/g, 'delonghi'], [/وايت بوينت/g, 'white point'], [/(?:ا|إ)تش بي/g, 'hp'],
  [/بلاي ?ستيشن/g, 'playstation'], [/(?:ا|إ)يربودز/g, 'airpods'], [/(?:ا|آ)يباد/g, 'ipad'], [/ماك ?بوك/g, 'macbook'],
  [/تلاج/g, 'ثلاج'], [/تليفزيون|تلفيزيون/g, 'تلفزيون'], [/مكيف/g, 'تكييف'],
  [/washing machines?/g, 'غساله'], [/refrigerators?|fridges?/g, 'ثلاجه'], [/head ?phones?|ear ?phones?|ear ?buds|headsets?/g, 'سماعه'], [/air conditioners?/g, 'تكييف'],
  [/vacuum cleaners?/g, 'مكنسه'], [/microwaves?/g, 'ميكرويف'], [/air ?fryers?/g, 'قلايه هوائيه'], [/blenders?/g, 'خلاط'], [/laptops?|notebooks?/g, 'لابتوب'],
];
const matchNorm = s => {
  let t = ' ' + normName(String(s || '').replace(/[\u060c\u061b\u061f\u0640]/g, ' ').replace(/(\d)([\u0600-\u06ff])/g, '$1 $2')) + ' ';   // الفاصلة العربي «،» = مسافة
  for (const [re, to] of MATCH_SYN) t = t.replace(re, to);
  return t.replace(/\s+/g, ' ');
};
// الكلمة العربي من غير «ات» و«ه» في الآخر (سماعات/سماعه ← سماع)
const stem = w => /^[\u0600-\u06ff]{5,}$/.test(w) ? w.replace(/(ات|ه)$/, '') : w;
// منتج اسمه فيه كل كلمات اللي بتدوّر عليه (البحث بالاسم في «بتابعها» و«دوّر على حاجة»): «ايفون 15» = iPhone 15 / ايفون 15 برو...
export function matchesQuery(title, q) {
  const words = matchNorm(q).trim().split(' ').filter(Boolean);
  if (!words.length) return false;
  const T = matchNorm(title);
  return words.every(w => /^\d/.test(w) || w.length < 3 ? T.includes(' ' + w + ' ') : T.includes(stem(w)));
}
export const isAccessory = title => ACCESSORY.test(normName(title));
// إكسسوار «بجد»: اسمه بيبدأ بكلمة إكسسوار (ريموت/جراب/شاحن...) أو فيه «بديل لـ»/«متوافق مع».
// أضيق من isAccessory علشان «تلفزيون ... مع ريموت» أو «موبايل ... مع شاحن» يفضلوا أجهزة
const ACC_LEAD = new RegExp('^(?:(?!(?:with|without|مع|بـ|و|بدون|غير|plus) )[^ ]+ ){0,4}(?:' + ['جراب', 'كفر', 'اسكرينه', 'سكرينه', 'واقي', 'لاصق', 'لاصقه', 'شاحن', 'كابل', 'كيبل', 'وصله', 'حامل', 'ستاند', 'قاعده', 'ريموت', 'جهاز تحكم', 'وحده تحكم', 'تحكم عن بعد', 'شنطه', 'حقيبه', 'غطاء', 'فلتر', 'بطاريه', 'قطع غيار', 'سير', 'استيك', 'حزام',
  'case', 'cover', 'protector', 'screen protector', 'tempered', 'charger', 'cable', 'holder', 'stand', 'mount', 'bracket', 'remote', 'replacement', 'bag', 'sleeve', 'filter', 'battery', 'strap', 'band for', 'skin'].join('|') + ')(?: |$)');
const ACC_ANY = /(?:^| )(?:بديل|متوافق مع|يتوافق مع|متوافقه مع|replacement|compatible|for use with|spare)(?: |$)/;
export const accessoryLike = title => { const t = normName(title); return ACC_LEAD.test(t) || ACC_ANY.test(t); };

// ---------- الفرق بين المواقع «يستاهل» ولا لأ ----------
// أرخص بـ 4 جنيه مش عرض. لازم الفرق يبقى 3% على الأقل (ومش أقل من 15 جنيه)، وفي الحاجات الغالية 250 جنيه كفاية
export const peerWorth = (price, other) => other > price && other - price >= Math.max(15, Math.min(250, other * 0.03));

// ---------- رخيص / عادي / غالي ----------
// سعره دلوقتي قصاد سعره في آخر 30 يوم، وقصاد نفس المنتج في المواقع التانية (زي جوجل). بيرجع null لو مفيش حاجة نقارن بيها
// other: {site, price} أرخص موقع تاني لنفس المنتج
export function priceLevel(price, S, other) {
  const hasH = !!(S && S.n >= 3), op = other && other.price > 0 ? other.price : null;
  if (!hasH && !op) return null;
  const cheaperElsewhere = op && op < price && peerWorth(op, price);
  let lv, why;
  if (cheaperElsewhere) { lv = 'high'; why = `أرخص في ${SITE_NAMES[other.site] || 'موقع تاني'} بـ ${fmt(price - op)} ج`; }
  else if (hasH) {
    const flat = S.max <= S.min * 1.02;
    if (price < S.min) { lv = 'low'; why = 'أقل سعر شفناه من أول ما بدأنا نتابعه'; }
    else if (price <= S.avg * 0.95) { lv = 'low'; why = `أقل من سعره العادي (${fmt(S.avg)} ج) بـ ${pct((S.avg - price) / S.avg)}%`; }
    else if (price <= S.min && !flat) { lv = 'low'; why = 'على أقل سعر شفناه'; }
    else if (price >= S.avg * 1.05) { lv = 'high'; why = `أغلى من سعره العادي (${fmt(S.avg)} ج) بـ ${pct((price - S.avg) / S.avg)}%`; }
    else { lv = 'mid'; why = S.min < price ? `سعره العادي حوالي ${fmt(S.avg)} ج، ونزل لـ ${fmt(S.min)} ج قبل كده` : `ده سعره العادي (${fmt(S.avg)} ج تقريباً)`; }
  } else if (op && peerWorth(price, op)) { lv = 'low'; why = `أرخص من ${SITE_NAMES[other.site] || 'موقع تاني'} بـ ${fmt(op - price)} ج`; }
  else { lv = 'mid'; why = `نفس سعره تقريباً في ${SITE_NAMES[other.site] || 'موقع تاني'}`; }
  const vals = [price, ...(hasH ? [S.min, S.max] : []), ...(op ? [op] : [])];
  return { lv, why, lo: Math.min(...vals), hi: Math.max(...vals), avg: hasH ? S.avg : null };
}

// ---------- سعر الكيلو واللتر والحتة ----------
// «زيت 1.6 لتر» ← لتر، «نسكافيه 200 جم × 2» ← 0.4 كيلو، «بامبرز 64 حفاضة» ← حتة. بترجع {k: 'kg'|'l'|'pc', q} أو null
const U_KG = 'kg|كجم|كيلو جرام|كيلوجرام|كيلو|كغ', U_G = 'g|gm|gr|grams?|جم|جرام|جرامات|غرام|غ', U_L = 'l|lt|ltr|liters?|litres?|لتر|لترات|ليتر', U_ML = 'ml|مل|ملل|مللي|ملي';
const U_PC = 'قطع|قطعه|حفاضه|حفاضات|حبه|حبات|كيس|اكياس|فتله|فتلة|منديل|مناديل|كبسوله|كبسولات|pcs|pieces|count|ct|diapers|bags?|wipes|capsules|sachets?|tablets';
export function unitInfo(title) {
  const t = ' ' + String(title || '').toLowerCase().replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/٫/g, '.').replace(/(\d),(\d)/g, '$1.$2').replace(/ة/g, 'ه').replace(/[أإآ]/g, 'ا') + ' ';
  const N = '(\\d+(?:\\.\\d+)?)', X = '\\s*[x×*]\\s*', E = '(?![a-z\u0600-\u06ff])';
  const pack = (() => {
    const m = new RegExp(`(?:pack of|عبوه|عدد|مجموعه من)\\s*(\\d{1,3})${E}|(\\d{1,3})\\s*(?:pack|packs|عبوات|عبوه|علب|علبه|زجاجات|pcs pack)${E}`).exec(t);
    return m ? +(m[1] || m[2]) : 1;
  })();
  const amount = (units, mul) => {
    // «6 × 1 لتر» أو «1 لتر × 6» أو «1 لتر»
    let m = new RegExp(`(\\d{1,3})${X}${N}\\s*(?:${units})${E}`).exec(t);
    if (m) return +m[1] * +m[2] * mul;
    m = new RegExp(`${N}\\s*(?:${units})${E}(?:${X}(\\d{1,3})${E})?`).exec(t);
    if (m) return +m[1] * (m[2] ? +m[2] : pack) * mul;
    return null;
  };
  const kg = amount(U_KG, 1) ?? amount(U_G, 0.001), l = amount(U_L, 1) ?? amount(U_ML, 0.001);
  const pcm = new RegExp(`(\\d{1,4})\\s*(?:${U_PC})${E}`).exec(t), pc = pcm ? +pcm[1] * (new RegExp(`(\\d{1,3})${X}\\d{1,4}\\s*(?:${U_PC})`).test(t) ? 1 : pack) : null;
  // فتلة الشاي «100 فتلة × 2 جرام»: الوزن الصغير ده وزن الحتة مش العبوة
  if (pc && pc >= 2 && kg != null && kg < 0.02) return { k: 'pc', q: pc };
  if (kg != null && kg >= 0.02 && kg <= 50) return { k: 'kg', q: +kg.toFixed(3) };
  if (l != null && l >= 0.02 && l <= 50) return { k: 'l', q: +l.toFixed(3) };
  if (pc != null && pc >= 2 && pc <= 2000) return { k: 'pc', q: pc };
  return null;
}
export const UNIT_AR = { kg: 'الكيلو', l: 'اللتر', pc: 'الحتة' };

// ---------- الدرجة من 10 ----------
// الخصم الحقيقي مقارنة بسعره (لحد 5 درجات)، أرخص سعر في الشهر (+1)، أرخص من نفس المنتج في موقع تاني (لحد 3)، البايع والتقييم،
// وبنخصم لو الموقع كاتب خصم مبالغ فيه. منتج جديد علينا من غير مقارنة: الخصم اللي الموقع كاتبه بيتحسب بس بربع وزنه.
export function scoreOf({ hasHistory, realDisc, lowest, peerGap, shownDisc, trusted, prime, rating, count, inflated }) {
  let sc = 1;
  if (hasHistory) { sc += Math.min(5, (realDisc || 0) * 100 / 6); if (lowest) sc += 1; }
  if (peerGap > 0) sc += 0.5 + Math.min(2.5, peerGap * 100 / 6);
  if (!hasHistory && !(peerGap > 0)) sc += Math.min(1.5, (shownDisc || 0) * 100 / 20);
  // Prime (أمازون بيشحنه ويضمن الرجوع) أعلى ثقة عند صاحب الأداة
  if (prime) sc += 1.5; else if (trusted === true) sc += 1; else if (trusted === false) sc -= 1;
  if (rating >= 4.5 && (count || 0) >= 50) sc += 0.5; else if (rating && rating < 4) sc -= 0.5;
  if (inflated) sc -= 1;
  return Math.max(1, Math.min(10, Math.round(sc * 2) / 2));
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
    sites: { amazon: true, noon: true, jumia: true, btech: true, carrefour: true, raya: true, twob: true, dream: true },
    cats: Object.fromEntries(CATEGORIES.map(([k]) => [k, { on: true, min: null, max: null }])),
    minDisc: 15, minRating: 4, trustedOnly: false,
    want: [], ban: ['جراب', 'اسكرينة', 'كابل', 'مستعمل'],
    notify: { hotOnly: true, quiet: true, watch: true, digest: true, alerts: true, weekly: true },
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
  if (obs.prime) obs = { ...obs, trusted: true };   // Prime = موثوق (وأكتر)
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
  const worth = !!cheapestOther && peerWorth(price, cheapestOther.price);
  if (worth) {
    if (obs.trusted === true && price <= cheapestOther.price * 0.9) hot = true;
    else if (!hot) good = true;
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
  if (worth) why.push(`✔ أرخص من ${SITE_NAMES[cheapestOther.site]} بـ ${fmt(cheapestOther.price - price)} ج`);
  if (obs.prime) why.push(`✔ Prime: أمازون بيشحنه ويضمن الرجوع${obs.rating ? ' ⭐' + obs.rating : ''}`);
  else if (obs.trusted === true) why.push(`✔ بايع موثوق (${TRUSTED_LABEL[obs.site]})${obs.rating ? ' ⭐' + obs.rating : ''}`);
  else if (obs.rating) why.push(`⭐ ${obs.rating}${obs.count ? ` (${fmt(obs.count)} تقييم)` : ''}`);
  if (inflated && shownDisc > 0) why.push(`⚠ الخصم اللي الموقع كاتبه (${pct(shownDisc)}%) مبالغ فيه والحقيقي ${pct(realDisc)}%`);
  if (!hasHistory) why.push('📊 لسه بنجمع سعره');

  const looksLikeOffer = hot || good || shownDisc >= d;
  const score = scoreOf({ hasHistory, realDisc, lowest: hasHistory && price < S.min, peerGap: worth ? (cheapestOther.price - price) / cheapestOther.price : 0, shownDisc, trusted: obs.trusted, prime: !!obs.prime, rating: obs.rating, count: obs.count, inflated });
  const level = priceLevel(price, hasHistory ? S : null, cheapestOther);
  const base = { why, realDisc, shownDisc, collecting: !hasHistory, ref, score, level };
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
  if (settings.trustedOnly && obs.trusted !== true && !obs.prime) return ignore(obs.trusted === false ? 'البايع مش موثوق' : 'معرفناش البايع مين (والإعداد «بايع موثوق بس» شغال)');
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
