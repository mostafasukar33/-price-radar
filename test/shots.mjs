// صور الشاشات (موبايل 390×844، deviceScaleFactor 2) نهاري وليلي.
// على GitHub Actions: بياخد مفتاح مؤقت من الـ Worker بتوكن OIDC. على الجهاز: BASE و KEY، و DEMO_IMAGES=1 بيحط صور بديلة
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(process.cwd() + '/');
const { chromium } = require('playwright');
const BASE = process.env.BASE || process.env.WORKER;
const OUT = process.env.OUT || 'shots';
let KEY = process.env.KEY;
if (!KEY && process.env.ACTIONS_ID_TOKEN_REQUEST_URL) {
  const t = await (await fetch(process.env.ACTIONS_ID_TOKEN_REQUEST_URL + '&audience=price-radar', { headers: { Authorization: 'Bearer ' + process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN } })).json();
  KEY = (await (await fetch(BASE + '/api/run/viewkey', { method: 'POST', headers: { Authorization: 'Bearer ' + t.value } })).json()).k;
}
if (!KEY) throw new Error('مفيش مفتاح');
mkdirSync(OUT, { recursive: true });
const EMOJI = { audio: '🎧', phones: '📱', kitchen: '🍳', laptops: '💻', gaming: '🎮' };
const browser = await chromium.launch();
const files = [];
for (const theme of ['light', 'dark']) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ar-EG', timezoneId: 'Africa/Cairo', colorScheme: theme, permissions: ['notifications'] });
  if (process.env.DEMO_IMAGES) await ctx.route(/img\.example/, r => { const c = (r.request().url().match(/\/(\w+)\.png/) || [])[1]; return r.fulfill({ contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect width="400" height="300" fill="#fff"/><text x="200" y="190" font-size="150" text-anchor="middle">${EMOJI[c] || '📦'}</text></svg>` }); });
  // المتصفح اللي بيصوّر مبيدعمش الإشعارات، فبنخليه يبان زي موبايل لسه فاتح الأداة لأول مرة (الإشعارات لسه متطلبتش)
  await ctx.addInitScript(() => { try { Object.defineProperty(Notification, 'permission', { get: () => 'default' }); } catch (e) {} });
  const page = await ctx.newPage();
  const shot = async name => { const f = `${OUT}/${theme}-${name}.png`; await page.waitForTimeout(700); await page.screenshot({ path: f }); files.push(f); };
  await page.goto(BASE + '/?k=' + encodeURIComponent(KEY), { waitUntil: 'networkidle' });
  await page.waitForSelector('#view > *'); await page.waitForTimeout(1500);
  await shot('1-deals');
  await page.evaluate(() => window.scrollBy(0, 700)); await shot('2-deals-more');
  const det = await page.$('details.ignored');
  if (det) { await det.evaluate(d => { d.open = true; d.scrollIntoView({ block: 'start' }); window.scrollBy(0, -120); }); await shot('3-ignored'); }
  await page.evaluate(() => window.scrollTo(0, 0));
  // صفحة المنتج (رخيص ولا غالي، تابعه، اشتريته)
  if (await page.$('.deal')) { await page.click('.deal'); await page.waitForSelector('#itemSheet:not([hidden]) .ihead'); await page.waitForTimeout(900); await shot('8-item'); await page.evaluate(() => document.querySelector('#itemSheet').scrollTo(0, 560)); await shot('8b-item-chart'); await page.goBack(); await page.waitForTimeout(400); }
  // 🔎 دوّر على حاجة (لصاحب الأداة بس)
  if (await page.$('#openSearch')) { await page.click('#openSearch'); await page.waitForSelector('#searchSheet:not([hidden]) #slist'); await shot('9-search'); await page.evaluate(() => document.querySelector('#searchSheet').scrollTo(0, 520)); await shot('9b-search-more'); await page.goBack(); await page.waitForTimeout(400); }
  await page.click('[data-tab="watch"]'); await shot('4-watch');
  await page.click('#openSettings'); await page.waitForSelector('#settings:not([hidden]) .group'); await shot('5-settings');
  await page.evaluate(() => document.querySelector('#settings').scrollTo(0, 900)); await shot('6-settings-cats');
  await page.evaluate(() => document.querySelector('#settings').scrollTo(0, 99999)); await shot('7-settings-notify');
  await ctx.close();
}
await browser.close();
// العروض اللي ظاهرة (الاسم كامل والسعر والسبب) علشان نراجع الحكم من السجل
if (process.env.GITHUB_ACTIONS) {
  const A = await (await fetch(BASE + '/api/app?k=' + encodeURIComponent(KEY))).json();
  // مين عمل آخر لفّة (github ولا home = كمبيوتر البيت) وإمتى، وحالة كل موقع
  if (A.lastRun) console.log('LASTRUN ' + JSON.stringify({ src: A.lastRun.src, at: new Date(A.lastRun.at).toISOString(), took: A.lastRun.took }));
  for (const [k, v] of Object.entries(A.sites || {})) console.log('SITE ' + k + ' ' + JSON.stringify({ ok: v.ok, pages: v.pages, items: v.items, missed: v.missed, fails: v.fails, reason: v.reason }));
  // لكل موقع: كام لقطة/كويس/متطنّش، وأكتر أسباب التطنيش، وكام منهم لسه بنجمع سعره
  const by = {};
  for (const it of A.items || []) { const b = by[it.site] = by[it.site] || { hot: 0, good: 0, ign: 0, collecting: 0, why: {} }; b[it.v]++; if (it.collecting) b.collecting++; if (it.v === 'ign') { const r = String(it.reason || '').replace(/[\d,.]+/g, 'N'); b.why[r] = (b.why[r] || 0) + 1; } }
  for (const [k, b] of Object.entries(by)) console.log('STATS ' + k + ' ' + JSON.stringify({ ...b, why: Object.entries(b.why).sort((x, y) => y[1] - x[1]).slice(0, 5) }));
  console.log('TRACKED ' + JSON.stringify(A.tracked));
  console.log('SUBS ' + JSON.stringify({ all: A.subs, guest: A.subsGuest, units: (A.units || []).length, scored: (A.items || []).filter(i => i.score != null).length }));
  for (const it of (A.items || []).filter(i => i.v !== 'ign')) console.log('DEAL ' + JSON.stringify({ v: it.v, site: it.site, title: it.title, price: it.price, other: it.other, avg: it.avg, why: it.why }));
}
// على GitHub: الصور بتتطبع في السجل (base64) علشان تتقري بـ gh api
if (process.env.GITHUB_ACTIONS) for (const f of files) {
  const b = readFileSync(f).toString('base64');
  console.log(`=== SHOT ${f.split('/').pop()} ${b.length}`);
  for (let i = 0; i < b.length; i += 8000) console.log('SHOTDATA ' + b.slice(i, i + 8000));
  console.log('=== END');
}
console.log(files.join('\n'));
