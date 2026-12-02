// جوميا مصر
export const id = 'jumia';
export const name = 'جوميا';
export const host = 'www.jumia.com.eg';

export const searchUrl = q => `https://www.jumia.com.eg/ar/catalog/?q=${encodeURIComponent(q)}`;
export const ownsUrl = u => /(^|\.)jumia\.com\.eg$/.test(new URL(u).hostname);

export async function detectBlock(page, status) {
  const title = (await page.title().catch(() => '')) || '';
  if (/Just a moment|Attention Required|Access denied|captcha/i.test(title)) return 'blocked: ' + title.slice(0, 40);
  const cf = await page.$('#challenge-form, #cf-challenge-running, iframe[src*="challenges.cloudflare"]').catch(() => null);
  if (cf) return 'cloudflare challenge';
  if (status === 403 || status === 429 || status === 503) return 'http ' + status;
  return null;
}

export async function extractSearch(page) {
  await page.waitForSelector('article.prd', { timeout: 15000 }).catch(() => {});
  return page.$$eval('article.prd', cards => cards.map(c => {
    const q = s => c.querySelector(s);
    const txt = s => (q(s)?.textContent || '').trim();
    const a = q('a.core') || q('a[href]');
    const href = a?.getAttribute('href') || '';
    const sku = a?.getAttribute('data-gtm-id') || a?.getAttribute('data-id') || q('[data-sku]')?.getAttribute('data-sku') || (href.match(/-(\d+)\.html/) || [])[1] || href;
    if (!href) return null;
    const img = q('img.img') || q('img');
    const badges = [...c.querySelectorAll('.bdg, [class*="bdg"], svg use, img[alt]')].map(e => (e.getAttribute('class') || '') + ' ' + (e.getAttribute('href') || e.getAttribute('xlink:href') || '') + ' ' + (e.getAttribute('alt') || '') + ' ' + (e.textContent || '').trim()).join(' | ');
    return {
      pid: 'jumia:' + sku, sku, title: txt('.name') || a?.getAttribute('data-gtm-name') || '',
      priceTxt: txt('.prc'), wasTxt: txt('.old'),
      image: img?.getAttribute('data-src') || img?.getAttribute('src') || '',
      ratingTxt: txt('.stars'), countTxt: txt('.rev'),
      mall: /_mall|mall|المول/i.test(badges) || /official store|متجر رسمي/i.test(c.textContent),
      express: /xprss|express/i.test(badges),
      badges: badges.slice(0, 300),
      url: new URL(href, location.origin).href.split('?')[0],
    };
  }).filter(Boolean));
}

export async function extractProduct(page) {
  await page.waitForSelector('h1', { timeout: 15000 }).catch(() => {});
  return page.evaluate(() => {
    const q = s => document.querySelector(s);
    const txt = s => (q(s)?.textContent || '').trim();
    const body = document.body.innerText || '';
    return {
      title: txt('h1'),
      priceTxt: txt('.-b.-ltr.-tal.-fs24') || txt('[data-price]') || txt('.-prc'),
      wasTxt: txt('.-tal.-gy5.-lthr') || txt('.-old'),
      seller: txt('section .-pts .-m') || '',
      mall: /jumia mall|جوميا مول|official store/i.test(body.slice(0, 8000)),
      image: q('img.-fw')?.getAttribute('data-src') || q('#imgs img')?.getAttribute('data-src') || '',
      ratingTxt: txt('.stars'),
      outOfStock: /out of stock|غير متوفر|نفذت/i.test(body.slice(0, 5000)),
    };
  });
}

export const trustedSeller = p => !!p.mall;
