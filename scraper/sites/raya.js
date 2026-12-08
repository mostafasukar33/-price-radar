// راية شوب. صفحة البحث بتتبني بالجافاسكريبت (الصفحة اللي بتيجي من السيرفر مفيهاش منتجات)، فبنفتحها زي أي زاير
// في متصفح عادي (live). اتجرب 8 ديسمبر 2026 من سيرفر: بتفتح عادي، 20 كارت في الصفحة، وفي ثانية ونص.
// لينك البحث من SearchAction في الصفحة الرئيسية: /ar/search/<كلمة>?search=<كلمة>
// الكارت: article.ProductCardPlpGrid (sellerfirstname/sellerlastname) > a.ProductCardPlpGrid__ImageLink + img
//   + p.ProductCardPlpGrid__Name + .ProductCardPlpGrid__Price .currency (الأول السعر، و.line-through قبل الخصم)
//   + .ProductCardPlpGrid__SellerTag: «منتج من راية» = راية نفسها (موثوق) أو «منتج من متجر شريك» (محل تاني بيبيع على راية)
export const id = 'raya';
export const name = 'راية';
export const host = 'www.rayashop.com';
export const live = true;

export const searchUrl = q => `https://www.rayashop.com/ar/search/${encodeURIComponent(q)}?search=${encodeURIComponent(q)}`;
export const ownsUrl = u => /(^|\.)rayashop\.com$/.test(new URL(u).hostname);

export async function detectBlock(page, status) {
  const title = (await page.title().catch(() => '')) || '';
  const body = await page.evaluate(() => (document.body?.innerText || '').slice(0, 600)).catch(() => '');
  if (/Just a moment|Attention Required|Access Denied|captcha|Verifying your connection/i.test(title + ' ' + body)) return 'الموقع طلب يتأكد إننا مش روبوت (مبنحاولش نعدّيها)';
  if (status === 403 || status === 429 || status === 503) return 'الموقع رفض الطلب (' + status + ')';
  return null;
}

// المنتجات بتظهر بعد ثانية أو اتنين. لو مفيش نتايج خالص بنستنى 15 ثانية بالكتير
export async function waitLive(page) {
  await page.waitForSelector('article.ProductCardPlpGrid', { timeout: 15000 });
  await page.waitForTimeout(800);
}

export async function extractSearch(page) {
  return page.evaluate(() => {
    const out = [], seen = new Set();
    for (const card of document.querySelectorAll('article.ProductCardPlpGrid, article[class*="ProductCard"]')) {
      const a = card.querySelector('a[href*="from=search"], a[class*="ImageLink"], a[href^="/ar/"]');
      if (!a) continue;
      const href = a.getAttribute('href') || '';
      const slug = (href.match(/^\/ar\/([^?#]+)/) || [])[1];
      if (!slug || seen.has(slug)) continue;
      seen.add(slug);
      const money = [...card.querySelectorAll('[class*="__Price"] .currency, [class*="Price"] .currency')];
      const now = money.find(e => !/line-through/.test(e.className) && !e.closest('[class*="bg-red"]'));
      const old = money.find(e => /line-through/.test(e.className));
      const im = card.querySelector('img');
      const tag = (card.querySelector('[class*="SellerTag"]')?.textContent || '').trim();
      const seller = ((card.getAttribute('sellerfirstname') || '') + ' ' + (card.getAttribute('sellerlastname') || '')).replace(/\s+HA$/i, '').replace(/\s+/g, ' ').trim();
      const own = /من راية/.test(tag) || /^raya shop$/i.test(seller);
      out.push({
        pid: 'raya:' + slug.slice(0, 120), sku: slug,
        title: (card.querySelector('[class*="__Name"]')?.textContent || im?.getAttribute('alt') || '').trim(),
        priceTxt: (now?.textContent || '').trim(), wasTxt: (old?.textContent || '').trim(),
        image: im?.getAttribute('src') || '',
        ratingTxt: '', countTxt: '',
        sponsored: /إعلان|Sponsored|ممول/i.test(card.textContent),
        unavailable: /غير متوفر|نفذت|نفدت|out of stock/i.test(card.textContent),
        trusted: own ? true : null,
        seller: own ? 'راية نفسها' : seller,
        url: new URL(href, 'https://www.rayashop.com').href.replace(/[?&]from=search/, ''),
      });
    }
    return out;
  });
}
