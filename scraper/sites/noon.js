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

// نون بيحط بيانات الصفحة جوه __NEXT_DATA__، ولو ملقيناهاش بنقرا الكروت من الصفحة
export async function extractSearch(page) {
  await page.waitForSelector('a[href*="/p/"], [data-qa*="product"]', { timeout: 15000 }).catch(() => {});
  return page.evaluate(() => {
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
      const img = [...box.querySelectorAll('img')].map(i => i.getAttribute('src') || '').find(s => /nooncdn|noon/.test(s)) || '';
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
  await page.waitForSelector('h1', { timeout: 15000 }).catch(() => {});
  return page.evaluate(() => {
    const q = s => document.querySelector(s);
    const txt = s => (q(s)?.textContent || '').trim();
    const body = document.body.innerText || '';
    return {
      title: txt('h1'),
      priceTxt: txt('[data-qa*="div-price-now"], [class*="priceNow"], [class*="PriceNow"]') || txt('[data-qa*="price"]'),
      wasTxt: txt('[data-qa*="div-price-was"], [class*="priceWas"], [class*="PriceWas"]'),
      seller: txt('[data-qa*="seller"], [class*="sellerName"], [class*="SellerName"]'),
      express: !!q('img[alt*="express" i], img[src*="express" i]'),
      image: [...document.querySelectorAll('img')].map(i => i.getAttribute('src') || '').find(s => /nooncdn/.test(s)) || '',
      outOfStock: /غير متوفر|نفذت الكمية|out of stock/i.test(body.slice(0, 5000)),
    };
  });
}

export const trustedSeller = p => !!p.express;
