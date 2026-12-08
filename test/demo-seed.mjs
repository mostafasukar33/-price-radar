// بيانات تجربة واقعية علشان نشوف الشاشات على الجهاز (wrangler dev فيه PUSH_TEST=1). مبتتبعتش للـ Worker الحقيقي أبداً
const BASE = process.env.BASE || 'http://127.0.0.1:8797', SECRET = process.env.RUN_SECRET || 'test-run-secret', KEY = process.env.KEY || 'test-app-key-123';
if (!/^http:\/\/127\.0\.0\.1/.test(BASE)) throw new Error('للجهاز بس');
const post = (p, b) => fetch(BASE + p, { method: 'POST', headers: { Authorization: 'Secret ' + SECRET, 'content-type': 'application/json' }, body: JSON.stringify(b) }).then(r => r.json());
const app = (p, b) => fetch(BASE + p + '?k=' + KEY, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then(r => r.json());
const URLS = { amazon: id => `https://www.amazon.eg/dp/${id}`, noon: id => `https://www.noon.com/egypt-ar/x/${id}/p/`, jumia: id => `https://www.jumia.com.eg/ar/x-${id}.html`, btech: id => `https://btech.com/ar/p/${id}`,
  raya: id => `https://www.rayashop.com/ar/${id}`, twob: id => `https://2b.com.eg/ar/${id}.html`, dream: id => `https://dream2000.com/products/${id}` };
const url = (site, id) => URLS[site](id);
const P = (site, id, cat, title, extra = {}) => ({ pid: site + ':' + id, site, cat, q: 'x', title, url: url(site, id), image: `https://img.example/${cat}.png`, rating: 4.5, count: 850, inStock: true, trusted: null, was: null, ...extra });
const now = Date.now() - 12 * 60e3;
const day = d => now - d * 864e5;
const hist = [
  [P('amazon', 'B0XM5AAAA1', 'audio', 'سماعة سوني WH-1000XM5 لاسلكية بخاصية إلغاء الضوضاء، أسود', { rating: 4.6, count: 3120 }), 15000, 5],
  [P('noon', 'N0A55AAAA1', 'phones', 'سامسونج جالاكسي A55 5G موبايل SM-A556E، 256 جيجا، رام 8 جيجا، أزرق', { rating: 4.4, count: 640 }), 17999, 6],
  [P('amazon', 'B0Q30AAAA1', 'audio', 'سماعة انكر ساوندكور لايف Q30 A3028 لاسلكية بإلغاء ضوضاء هجين', { rating: 4.5, count: 9800 }), 2600, 6],
  [P('amazon', 'B0JBLAAAA1', 'audio', 'سماعة JBL Tune 520BT لاسلكية فوق الأذن، أسود', { rating: 4.5, count: 4100 }), 2000, 6],
  [P('amazon', 'B0TEFAAAA1', 'kitchen', 'خلاط تيفال بليند فورس BL4271 بقوة 800 وات', { rating: 4.3, count: 1500 }), 1500, 6],
];
// لابتوب: السعر علي في الأسبوعين اللي فاتوا
const lap = P('noon', 'N0LAPAAAA1', 'laptops', 'لابتوب لينوفو IdeaPad Slim 3 15IRH8 كور i5، رام 16 جيجا، 512 جيجا SSD', { rating: 4.2, count: 210 });
for (let d = 20; d >= 1; d--) {
  const obs = [];
  for (const [p, price, n] of hist) if (d <= n) obs.push({ ...p, price });
  obs.push({ ...lap, price: d > 10 ? 24999 : 28999 });
  await post('/api/run/report', { now: day(d), startedAt: day(d), finishedAt: day(d), jobs: [], status: { amazon: { ok: true, pages: 2, items: 50 }, noon: { ok: true, pages: 2, items: 40 } }, obs });
}
const w1 = await app('/api/watch', { url: 'https://www.amazon.eg/dp/B0CHX1W1XY', target: 38000 });
const w2 = await app('/api/watch', { url: 'https://www.noon.com/egypt-ar/playstation-5-slim/N70017420V/p/', target: 24000 });
const ids = w2.watch.map(w => w.id);
await app('/api/watch', { q: 'جالاكسي A55', target: 17000 });
const s = await fetch(BASE + '/api/app?k=' + KEY).then(r => r.json()); s.settings.want = ['بلايستيشن 5', 'ايربودز']; await app('/api/settings', s.settings);
const final = [
  { ...hist[0][0], price: 12000, was: 18000, trusted: true, prime: true },
  P('noon', 'N0XM5AAAA1', 'audio', 'سماعة سوني WH-1000XM5 لاسلكية', { price: 14500 }),
  { ...hist[1][0], price: 15199, was: 19999, trusted: true },
  P('noon', 'N0HD9252A1', 'kitchen', 'قلاية هوائية فيليبس HD9252 سعة 4.1 لتر، 1400 وات', { price: 3299, was: 4199, trusted: true, rating: 4.7, count: 520 }),
  P('amazon', 'B0HD9252A1', 'kitchen', 'Philips Essential Airfryer HD9252/90, 4.1L, 1400W', { price: 3799 }),
  { ...hist[2][0], price: 2399, was: 2999 },
  P('noon', 'N0RW4AAAA1', 'audio', 'ساعة شاومي ريدمي ووتش 4 الذكية BHR7848GL، أسود', { price: 2950, was: 3499, rating: 4.4 }),
  P('amazon', 'B0RW4AAAA1', 'audio', 'Xiaomi Redmi Watch 4 Smart Watch BHR7848GL Obsidian Black', { price: 3100 }),
  { ...hist[3][0], price: 2000, was: 3500 },
  P('noon', 'N0CASEAAA1', 'phones', 'جراب ايفون 15 برو ماكس سيليكون مع ماج سيف', { price: 199, was: 450 }),
  { ...lap, price: 26499, was: 32999 },
  { ...hist[4][0], price: 1200, was: 1699, inStock: false },
  P('amazon', 'B0T800AAA1', 'audio', 'ساعة ذكية T800 Ultra بشاشة 2.09 بوصة', { price: 499, was: 1200, rating: 3.6 }),
  P('noon', 'N0WH520AA1', 'audio', 'سماعة سوني WH-CH520 لاسلكية بالبلوتوث على الأذن مع ميكروفون، بيج', { price: 1899, was: 2499, trusted: true, image: 'https://f.nooncdn.com/s/app/com/noon/images/media-placeholder.svg' }),
  P('amazon', 'B0WH520AA1', 'audio', 'Sony WH-CH520 Wireless Headphones Bluetooth On-Ear, Beige', { price: 2150 }),
  // موبايلات من غير كود موديل: بتتقارن بالاسم
  P('noon', 'N0A55BBBB1', 'phones', 'سامسونج جالاكسي A55 5G رام 8 جيجا 256 جيجا، كحلي', { price: 17499, trusted: true, rating: 4.5, count: 310 }),
  P('amazon', 'B0A55BBBB1', 'phones', 'Samsung Galaxy A55 5G, 8GB RAM, 256GB, Awesome Navy', { price: 19999, trusted: true }),
  // سوبر ماركت: سعر اللتر
  ...[['N0OIL1', 'زيت عباد الشمس كريستال 1.6 لتر', 165], ['N0OIL2', 'زيت ذرة عافية 2.2 لتر', 205], ['N0OIL3', 'زيت خليط هلا 700 مل', 75], ['N0OIL4', 'زيت عباد الشمس 4 × 0.8 لتر', 320]]
    .map(([id, t, price]) => P('noon', id, 'grocery', t, { q: 'زيت طعام', price, rating: 4.4 })),
];
const r = await post('/api/run/report', { now, startedAt: now - 95e3, finishedAt: now, jobs: [{ cat: 'audio', q: 'سماعات سوني' }, { cat: 'kitchen', q: 'قلاية هوائية' }, { cat: 'phones', q: 'موبايل سامسونج جالاكسي' }, { cat: 'grocery', q: 'زيت طعام' }, { cat: 'want', q: 'جالاكسي A55' }], status: { amazon: { ok: true, pages: 2, items: 58 }, noon: { ok: true, pages: 2, items: 41 } }, obs: final,
  watch: [{ id: ids[0], ok: true, price: 40999, title: 'ابل ايفون 15 (128 جيجا) - أسود', image: 'https://img.example/phones.png' }, { id: ids[1], ok: true, price: 23899, title: 'سوني بلايستيشن 5 سليم - نسخة الديسك', image: 'https://img.example/gaming.png' }] });
console.log(JSON.stringify(r));
// 🔎 دوّر على حاجة: واحدة جاهزة وواحدة لسه بندوّر عليها، و«اشتريته»، و«تابعه في كل المواقع»
const sr = await app('/api/search', { q: 'غسالة توشيبا 8 كيلو' });
const W = (site, id, title, price, extra = {}) => P(site, id, 'want', title, { q: 'غسالة توشيبا 8 كيلو', price, image: 'https://img.example/appliances.png', ...extra });
await post('/api/run/report', { now: now + 60e3, startedAt: now, finishedAt: now + 60e3, jobs: [{ cat: 'want', q: 'غسالة توشيبا 8 كيلو', s: sr.id }], status: { amazon: { ok: true, pages: 1, items: 3 }, noon: { ok: true, pages: 1, items: 2 }, jumia: { ok: true, pages: 1, items: 2 }, btech: { ok: true, pages: 1, items: 1 }, raya: { ok: true, pages: 1, items: 2 }, twob: { ok: true, pages: 1, items: 1 }, dream: { ok: true, pages: 1, items: 1 } }, obs: [
  W('noon', 'N0TW1', 'توشيبا غسالة ملابس فوق اتوماتيك 8 كيلو TW-BK90S2 فضي', 16999, { trusted: true }),
  W('amazon', 'B0TW1', 'غسالة توشيبا 8 كيلو تحميل علوي اتوماتيك TW-BK90S2، فضي', 17450, { prime: true, trusted: true, rating: 4.6 }),
  W('jumia', 'J0TW1', 'Toshiba غسالة 8 كيلو TW-BK90S2 فضي', 18200),
  W('amazon', 'B0TW2', 'غسالة توشيبا فول اتوماتيك 8 كيلو تحميل أمامي TW-BL90A2EG أبيض', 21999, { prime: true, trusted: true, rating: 4.4 }),
  W('noon', 'N0TW3', 'توشيبا غسالة 8 كيلو فوق اتوماتيك AW-DUJ900', 15499, { inStock: false }),
  W('raya', 'toshiba-tw-bk90s2-raya', 'غسالة ملابس توشيبا فوق اوتوماتيك، تحميل علوي، 8 كجم، فضي - TW-BK90S2', 17200, { was: 21500, trusted: true, seller: 'راية نفسها', rating: null }),
  W('raya', 'toshiba-tw-bk90s2-zone', 'غسالة ملابس توشيبا فوق اوتوماتيك، 8 كجم، فضي - TW-BK90S2', 16650, { was: 20800, seller: 'Appliance Zone', rating: null }),
  W('twob', '88123', 'غسالة توشيبا فوق اوتوماتيك 8 كيلو TW-BK90S2 فضي', 17999, { trusted: true, rating: 4.5, count: 64 }),
  W('dream', '8324044816523', 'غسالة ملابس توشيبا إنفرتر تعبئة أمامية، 8 كجم TW-BL90A2EG - أبيض', 21400, { was: 24600, trusted: true, rating: null }),
  W('btech', 'b7e1c2', 'غسالة توشيبا فوق اوتوماتيك 8 كجم AW-DUJ900 رمادي', 15899, { trusted: true, rating: null }),
] });
await app('/api/search', { q: 'تكييف شارب 1.5 حصان' });
await app('/api/bought', { pid: 'amazon:B0XM5AAAA1' });
await app('/api/bought', { pid: 'noon:N0HD9252A1' });
await app('/api/watch', { pid: 'noon:N0RW4AAAA1', target: 2600 });
