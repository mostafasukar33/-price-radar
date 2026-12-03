// بي تك. لينك البحث /ar/s?q= (من SearchAction في الصفحة الرئيسية). اتجرب 3 ديسمبر 2026: من GitHub مباشرة بيرجّع 20 كارت،
// ومن سيرفر الأداة الصفحة بتيجي من غير منتجات، فبنطلبه مباشرة الأول حتى على GitHub (directFirst)
// الكارت: article[data-testid=product-card] > h3#product-card-title + a#product-card-link (/ar/p/<رقم>?offering_id=) + span#current-price + img
export const id = 'btech';
export const name = 'بي تك';
export const host = 'btech.com';
export const directFirst = true;

export const searchUrl = q => `https://btech.com/ar/s?q=${encodeURIComponent(q)}`;
export const ownsUrl = u => /(^|\.)btech\.com$/.test(new URL(u).hostname);

export async function detectBlock(page, status) {
  const title = (await page.title().catch(() => '')) || '';
  const body = await page.evaluate(() => (document.body?.innerText || '').slice(0, 600)).catch(() => '');
  if (/Just a moment|Attention Required|Access Denied|captcha/i.test(title + ' ' + body)) return 'الموقع طلب يتأكد إننا مش روبوت (مبنحاولش نعدّيها)';
  if (status === 403 || status === 429 || status === 503) return 'الموقع رفض الطلب (' + status + ')';
  return null;
}

export async function extractSearch(page) {
  return page.evaluate(() => {
    const out = [], seen = new Set();
    for (const card of document.querySelectorAll('article[data-testid="product-card"], [data-testid="product-card"]')) {
      const a = card.querySelector('a[data-testid="product-card-link"], a[href*="/p/"]');
      if (!a) continue;
      const href = a.getAttribute('href') || '';
      const sku = (href.match(/\/p\/([^/?#]+)/) || [])[1];
      if (!sku || seen.has(sku)) continue;
      seen.add(sku);
      const txt = s => (card.querySelector(s)?.textContent || '').trim();
      const priceBox = card.querySelector('[data-testid="product-card-price"]');
      const cur = card.querySelector('[data-testid="current-price"]');
      // السعر قبل الخصم: أي رقم تاني جوه حتة السعر غير السعر الحالي (أو مشطوب)
      const old = priceBox && [...priceBox.querySelectorAll('[data-testid], s, del, span')].find(e => e !== cur && !e.contains(cur) && !cur?.contains(e) && /[\d٠-٩]/.test(e.textContent) && !/%/.test(e.textContent));
      const im = card.querySelector('img');
      out.push({
        pid: 'btech:' + sku, sku,
        title: txt('[data-testid="product-card-title"]') || a.textContent.trim() || im?.getAttribute('alt') || '',
        priceTxt: (cur?.textContent || '').trim(),
        wasTxt: (old?.textContent || '').trim(),
        image: im?.getAttribute('src') || im?.getAttribute('data-src') || '',
        ratingTxt: txt('[data-testid*="rating"]'), countTxt: '',
        sponsored: /إعلان|Sponsored|ممول/i.test(txt('[data-testid*="badge"], [data-testid*="sponsor"]')),
        unavailable: /غير متوفر|نفذت الكمية|out of stock/i.test(card.textContent),
        trusted: null,
        url: new URL(href, 'https://btech.com').href,
      });
    }
    return out;
  });
}
