// تجربة: بيقرا 20 منتج من كل موقع ويطبع النتيجة (بيشتغل على GitHub Actions)
import { writeFileSync } from 'node:fs';
import { openBrowser, visit, autoScroll, parsePrice, parseRating, parseCount, politeWait } from './lib.js';
import * as amazon from './sites/amazon.js';
import * as noon from './sites/noon.js';
import * as jumia from './sites/jumia.js';

const QUERY = process.env.PROBE_QUERY || 'سماعات سوني';
const sites = [amazon, noon, jumia];
const { browser, context } = await openBrowser();
const report = {};
for (const site of sites) {
  const page = await context.newPage();
  const r = { query: QUERY, url: site.searchUrl(QUERY) };
  const t0 = Date.now();
  const v = await visit(page, r.url, site);
  Object.assign(r, v, { title: await page.title().catch(() => '') });
  if (v.ok) {
    await autoScroll(page, 4);
    const raw = await site.extractSearch(page).catch(e => { r.err = String(e.message).slice(0, 200); return []; });
    r.tiles = raw.length;
    const items = raw.slice(0, 20).map(p => ({ ...p, price: parsePrice(p.priceTxt), was: parsePrice(p.wasTxt), rating: parseRating(p.ratingTxt), count: parseCount(p.countTxt) }));
    r.found = items.length;
    r.withPrice = items.filter(p => p.price).length;
    r.withWas = items.filter(p => p.was).length;
    r.withImage = items.filter(p => p.image).length;
    r.withRating = items.filter(p => p.rating).length;
    r.withTitle = items.filter(p => p.title).length;
    r.sample = items.slice(0, 3).map(({ _html, ...p }) => p);
    r.firstHtml = (raw[0] && raw[0]._html) || null;
    r.nextData = await page.evaluate(() => { const s = document.getElementById('__NEXT_DATA__'); return s ? s.textContent.length : 0; }).catch(() => 0);
    // نجرب صفحة منتج واحد
    const first = items.find(p => p.url);
    if (first) {
      await politeWait();
      const pv = await visit(page, first.url, site);
      r.product = pv.ok ? await site.extractProduct(page).catch(e => ({ err: String(e.message).slice(0, 200) })) : pv;
    }
    if (!r.found) r.bodyStart = await page.evaluate(() => document.body.innerText.slice(0, 800)).catch(() => '');
  }
  r.seconds = Math.round((Date.now() - t0) / 1000);
  report[site.id] = r;
  const line = v.ok ? `${site.id}: اتقرى — ${r.found} منتج (بسعر ${r.withPrice}، بصورة ${r.withImage}، بتقييم ${r.withRating}، بسعر مشطوب ${r.withWas})` : `${site.id}: مقفول — ${v.reason}`;
  console.log('::notice title=' + site.id + '::' + line);
  await page.close();
  await politeWait();
}
await browser.close();
writeFileSync('probe-result.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
