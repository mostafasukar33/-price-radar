// أمازون مصر
export const id = 'amazon';
export const name = 'أمازون';
export const host = 'www.amazon.eg';

export const searchUrl = q => `https://www.amazon.eg/s?k=${encodeURIComponent(q)}&language=ar_AE`;
export const productUrl = asin => `https://www.amazon.eg/dp/${asin}`;
export const ownsUrl = u => /(^|\.)amazon\.eg$/.test(new URL(u).hostname);

export async function detectBlock(page, status) {
  const url = page.url();
  const title = (await page.title().catch(() => '')) || '';
  if (/validateCaptcha|\/errors\//.test(url)) return 'captcha (منعدّيهاش)';
  const hasCaptcha = await page.$('form[action*="validateCaptcha"], #captchacharacters').catch(() => null);
  if (hasCaptcha) return 'captcha (منعدّيهاش)';
  if (/Robot Check|Sorry! Something went wrong|^عذرًا!?$/i.test(title.trim())) return 'الموقع منع (صفحة عذرًا)';
  return null;
}

// بيقرا كروت نتايج البحث
export async function extractSearch(page) {
  return page.$$eval('div[data-component-type="s-search-result"][data-asin]', cards => cards.map(c => {
    const q = s => c.querySelector(s);
    const txt = s => (q(s)?.textContent || '').trim();
    const asin = c.getAttribute('data-asin');
    if (!asin) return null;
    const title = (q('h2')?.getAttribute('aria-label') || txt('h2 span') || txt('h2')).trim();
    const price = txt('.a-price:not(.a-text-price) .a-offscreen') || txt('.a-price .a-offscreen');
    const was = txt('.a-price.a-text-price .a-offscreen') || txt('[data-a-strike="true"] .a-offscreen');
    const img = q('img.s-image');
    const ratingTxt = q('i[class*="a-star"] .a-icon-alt, span.a-icon-alt')?.textContent || '';
    const countEl = q('a[href*="customerReviews"] span, span.s-underline-text, [aria-label*="تقييم"], [aria-label*="ratings"]');
    const sponsored = !!q('.puis-sponsored-label-text, [aria-label="Sponsored"], .s-sponsored-label-info-icon');
    const unavailable = /غير متوفر|unavailable/i.test(c.textContent);
    return {
      pid: 'amazon:' + asin, sku: asin, title, priceTxt: price, wasTxt: was,
      image: img?.getAttribute('src') || '',
      ratingTxt, countTxt: countEl?.getAttribute('aria-label') || countEl?.textContent || '',
      prime: !!q('i[class*="a-icon-prime"], .s-prime, [aria-label*="Prime"], [aria-label*="برايم"], img[alt*="Prime"]'),
      sponsored, unavailable,
      url: 'https://www.amazon.eg/dp/' + asin,
    };
  }).filter(Boolean));
}

// صفحة المنتج: السعر والبايع والمخزن
export async function extractProduct(page) {
  return page.evaluate(() => {
    const q = s => document.querySelector(s);
    const txt = s => (q(s)?.textContent || '').trim();
    const price = txt('#corePrice_feature_div .a-price:not(.a-text-price) .a-offscreen') || txt('#corePriceDisplay_desktop_feature_div .a-price:not(.a-text-price) .a-offscreen') || txt('.priceToPay .a-offscreen') || txt('#price_inside_buybox') || txt('.a-price .a-offscreen');
    const was = txt('#corePriceDisplay_desktop_feature_div .a-text-price .a-offscreen') || txt('.basisPrice .a-offscreen');
    const seller = txt('#sellerProfileTriggerId') || txt('#merchantInfoFeature_feature_div .offer-display-feature-text-message') || txt('#merchant-info');
    const shipsFrom = txt('#fulfillerInfoFeature_feature_div .offer-display-feature-text-message');
    const avail = txt('#availability');
    const asin = (location.pathname.match(/\/dp\/([A-Z0-9]{10})/) || [])[1] || q('input#ASIN')?.value || '';
    return {
      sku: asin, title: txt('#productTitle'), priceTxt: price, wasTxt: was, seller, shipsFrom, availTxt: avail,
      image: q('#landingImage')?.getAttribute('data-old-hires') || q('#landingImage')?.getAttribute('src') || '',
      ratingTxt: q('#acrPopover')?.getAttribute('title') || txt('#acrPopover .a-icon-alt'),
      countTxt: txt('#acrCustomerReviewText'),
      outOfStock: !!q('#outOfStock') || /غير متوفر|unavailable/i.test(avail),
      noBuyBox: !q('#add-to-cart-button'),
    };
  });
}

// "أمازون نفسه": البايع أمازون (أو مفيش بايع مكتوب والشحن من أمازون)
export function trustedSeller(p) {
  const s = (p.seller || '').toLowerCase();
  return /amazon|أمازون/.test(s);
}

// للتجربة بس (DRY): فين كلمة Prime في الصفحة وفي أول كارت
export async function debugPage(page) {
  return page.evaluate(() => {
    const html = document.documentElement.outerHTML, hits = [];
    const re = /prime|برايم|FREE delivery|توصيل مجاني|Fulfilled|بواسطة أمازون/gi; let m;
    while ((m = re.exec(html)) && hits.length < 14) hits.push(html.slice(Math.max(0, m.index - 160), m.index + 120).replace(/\s+/g, ' '));
    const c = document.querySelector('div[data-component-type="s-search-result"][data-asin]');
    const t = c ? c.innerText.replace(/\s+/g, ' ').slice(0, 600) : '';
    return { len: html.length, hits, card: t };
  });
}
