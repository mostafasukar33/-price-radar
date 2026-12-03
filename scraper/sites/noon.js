// نون مصر
export const id = 'noon';
export const name = 'نون';
export const host = 'www.noon.com';

export const searchUrl = q => `https://www.noon.com/egypt-ar/search/?q=${encodeURIComponent(q)}`;
export const ownsUrl = u => /(^|\.)noon\.com$/.test(new URL(u).hostname);

export async function detectBlock(page, status) {
  const title = (await page.title().catch(() => '')) || '';
  const body = await page.evaluate(() => (document.body?.innerText || '').slice(0, 600)).catch(() => '');
  if (/Access Denied|Just a moment|Attention Required|captcha/i.test(title + ' ' + body)) return 'blocked: ' + title.slice(0, 40);
  if (status === 403 || status === 429 || status === 503) return 'http ' + status;
  return null;
}

// بنقرا الكروت من الصفحة
export async function extractSearch(page) {
  return page.evaluate(() => {
    // صورة المنتج الحقيقية: نون بيحط صورة فاضية (media-placeholder.svg) الأول وبعدها صورة المنتج (f.nooncdn.com/p/...)، فبناخد أول صورة منتج وبحجم صغير
    const pickImg = root => { const u = [...root.querySelectorAll('img')].map(i => i.getAttribute('src') || i.getAttribute('data-src') || '').find(x => /nooncdn\.com\/p\//.test(x) && !/placeholder|\.svg/i.test(x)) || ''; return u.replace(/([?&]width=)\d+/, (m, a) => a + '400'); };
    const out = [];
    const seen = new Set();
    const links = [...document.querySelectorAll('a[href*="/p/"]')];
    for (const a of links) {
      const href = a.getAttribute('href') || '';
      const m = href.match(/\/([A-Z0-9]{8,}[A-Z0-9-]*)\/p\//i);
      const sku = m ? m[1] : null;
      if (!sku || seen.has(sku)) continue;
      seen.add(sku);
      const box = a.closest('[data-qa*="product"], [class*="productBox"], [class*="ProductBox"]') || a;
      const txt = s => (box.querySelector(s)?.textContent || '').trim();
      const title = box.querySelector('[data-qa*="product-name"], [data-qa*="name"]')?.getAttribute('title') || txt('[data-qa*="product-name"]') || txt('[data-qa*="name"]') || box.querySelector('img')?.getAttribute('alt') || '';
      const priceTxt = txt('[data-qa*="price"] strong, strong[class*="amount"], [class*="sellingPrice"], [class*="amount"]');
      const wasTxt = txt('[class*="oldPrice"], [class*="OldPrice"], del, s');
      const img = pickImg(box);
      const rating = txt('[class*="rating"] [class*="value"], [class*="Rating"] span, [data-qa*="rating"]');
      const count = txt('[class*="count"], [class*="Count"]');
      const express = !!box.querySelector('img[alt*="express" i], img[src*="express" i], [class*="express" i]');
      const html = box.outerHTML.length < 6000 ? box.outerHTML : box.outerHTML.slice(0, 6000);
      out.push({ pid: 'noon:' + sku, sku, title, priceTxt, wasTxt, image: img, ratingTxt: rating, countTxt: count, express, url: new URL(href, location.origin).href.split('?')[0], _html: html });
    }
    return out;
  });
}

export async function extractProduct(page) {
  return page.evaluate(() => {
    // صورة المنتج الحقيقية: نون بيحط صورة فاضية (media-placeholder.svg) الأول وبعدها صورة المنتج (f.nooncdn.com/p/...)، فبناخد أول صورة منتج وبحجم صغير
    const pickImg = root => { const u = [...root.querySelectorAll('img')].map(i => i.getAttribute('src') || i.getAttribute('data-src') || '').find(x => /nooncdn\.com\/p\//.test(x) && !/placeholder|\.svg/i.test(x)) || ''; return u.replace(/([?&]width=)\d+/, (m, a) => a + '400'); };
    const q = s => document.querySelector(s);
    const txt = s => (q(s)?.textContent || '').trim();
    const body = document.body.innerText || '';
    return {
      title: txt('h1'),
      priceTxt: txt('[data-qa*="div-price-now"], [class*="priceNow"], [class*="PriceNow"]') || txt('[data-qa*="price"]'),
      wasTxt: txt('[data-qa*="div-price-was"], [class*="priceWas"], [class*="PriceWas"]'),
      seller: txt('[data-qa*="seller"], [class*="sellerName"], [class*="SellerName"]'),
      express: !!q('img[alt*="express" i], img[src*="express" i]'),
      image: pickImg(document),
      outOfStock: /غير متوفر|نفذت الكمية|out of stock/i.test(body.slice(0, 5000)),
    };
  });
}

export const trustedSeller = p => !!p.express;

// للتجربة بس (DRY): شكل الصور في أول كام كارت، وفين بيانات الصورة الحقيقية في الصفحة
export async function debugPage(page, raw) {
  return page.evaluate(sku => {
    const imgs = [...document.querySelectorAll('a[href*="/p/"] img')].slice(0, 6).map(i => Object.fromEntries([...i.attributes].map(a => [a.name, a.value.slice(0, 200)])));
    const sources = [...document.querySelectorAll('a[href*="/p/"] source, a[href*="/p/"] noscript')].slice(0, 4).map(x => x.outerHTML.slice(0, 400));
    const html = document.documentElement.outerHTML;
    const near = [];
    let i = -1;
    while (sku && near.length < 4 && (i = html.indexOf(sku, i + 1)) !== -1) near.push(html.slice(Math.max(0, i - 250), i + 350));
    const keys = (html.match(/image_?[kK]ey[^,]{0,120}/g) || []).slice(0, 5);
    const cdn = [...new Set((html.match(/https?:\/\/[a-z0-9.]*nooncdn\.com\/[^"'\s)\\]{0,160}/g) || []))].slice(0, 12);
    const scripts = [...document.scripts].map(s => (s.id || s.type || 'inline') + ':' + s.textContent.length).slice(0, 30);
    return { imgs, sources, near, keys, cdn, scripts, htmlLen: html.length };
  }, raw[0]?.sku);
}
