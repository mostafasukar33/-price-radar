// دريم 2000 (متجر Shopify). صفحة البحث /search?q=...&type=product بتيجي من السيرفر فيها المنتجات على طول.
// اتجرب 8 ديسمبر 2026 من سيرفر: بتفتح (1.4 مليون حرف)، بس ساعات الصفحة الرئيسية بتطلّع «Verifying your connection» — منعدّيهاش.
// كل كارت (.product-card__wrapper) فيه بيانات مرتبة في x-labels-data: id وavailable وtitle وprice وcompare_at_price (بالقرش) وqty.
// دريم بيبيع حاجته بنفسه (مش سوق فيه بياعين تانيين) فالبايع موثوق.
export const id = 'dream';
export const name = 'دريم 2000';
export const host = 'dream2000.com';
export const directFirst = true;

export const searchUrl = q => `https://dream2000.com/search?q=${encodeURIComponent(q)}&type=product`;
export const ownsUrl = u => /(^|\.)dream2000\.com$/.test(new URL(u).hostname);

export async function detectBlock(page, status) {
  const title = (await page.title().catch(() => '')) || '';
  const body = await page.evaluate(() => (document.body?.innerText || '').slice(0, 600)).catch(() => '');
  if (/Just a moment|Attention Required|Access Denied|captcha|Verifying your connection|connection needs to be verified/i.test(title + ' ' + body)) return 'الموقع طلب يتأكد إننا مش روبوت (مبنحاولش نعدّيها)';
  if (status === 403 || status === 429 || status === 503) return 'الموقع رفض الطلب (' + status + ')';
  return null;
}

export async function extractSearch(page) {
  return page.evaluate(() => {
    const out = [], seen = new Set();
    for (const card of document.querySelectorAll('.product-card__wrapper, [id^="ProductCard_"]')) {
      const a = card.querySelector('a[href*="/products/"]');
      if (!a) continue;
      const href = a.getAttribute('href') || '';
      const handle = (href.match(/\/products\/([^/?#]+)/) || [])[1];
      if (!handle || seen.has(handle)) continue;
      seen.add(handle);
      let d = {};
      try { d = JSON.parse(card.querySelector('[x-labels-data]')?.getAttribute('x-labels-data') || '{}'); } catch (e) {}
      const cents = v => typeof v === 'number' && v > 0 ? String(v / 100) : '';
      const im = card.querySelector('img.product-card__image, img');
      let image = im?.getAttribute('src') || '';
      if (image.startsWith('//')) image = 'https:' + image;
      const txt = s => (card.querySelector(s)?.textContent || '').trim();
      out.push({
        pid: 'dream:' + (d.id || handle), sku: String(d.id || handle),
        title: (d.title || a.getAttribute('aria-label') || txt('.product-card__title, [class*="title"]') || '').trim(),
        priceTxt: cents(d.price) || d.price_with_currency || txt('.price, [class*="price"]'),
        wasTxt: d.compare_at_price > d.price ? cents(d.compare_at_price) : '',
        image,
        ratingTxt: '', countTxt: '',
        sponsored: false,
        unavailable: d.available === false || /نفذت|غير متوفر|sold out/i.test(txt('[class*="badge"], [class*="sold"]')),
        trusted: true,
        url: new URL('/products/' + handle, 'https://dream2000.com').href,
      });
    }
    return out;
  });
}
