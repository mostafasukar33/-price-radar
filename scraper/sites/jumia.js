// جوميا مصر. بيطلّع تحدي كلاود فلير «Just a moment» لأي سيرفر (GitHub وشبكة كلاود فلير، اتجرب 3 ديسمبر 2026)،
// فبيتقرا من كمبيوتر البيت بس (الخطة مبتدّيهوش للفّة GitHub). لو التحدي ظهر حتى من البيت: منعدّيهوش، والموقع بيتسجّل «مقفول».
// شكل الكارت المعروف: article.prd > a.core (data-gtm-*/data-ga4-*) > img.img + h3.name + div.prc + div.old + div.stars + علامة Jumia Express
export const id = 'jumia';
export const name = 'جوميا';
export const host = 'www.jumia.com.eg';
export const homeOnly = true;

export const searchUrl = q => `https://www.jumia.com.eg/ar/catalog/?q=${encodeURIComponent(q)}`;
export const ownsUrl = u => /(^|\.)jumia\.com\.eg$/.test(new URL(u).hostname);

export async function detectBlock(page, status) {
  const title = (await page.title().catch(() => '')) || '';
  const body = await page.evaluate(() => (document.body?.innerText || '').slice(0, 600)).catch(() => '');
  if (/Just a moment|Attention Required|Access Denied|captcha|cf-chl/i.test(title + ' ' + body)) return 'الموقع طلب يتأكد إننا مش روبوت (مبنحاولش نعدّيها)';
  if (status === 403 || status === 429 || status === 503) return 'الموقع رفض الطلب (' + status + ')';
  return null;
}

export async function extractSearch(page) {
  return page.evaluate(() => {
    const out = [], seen = new Set();
    const cards = [...document.querySelectorAll('article.prd, article.c-prd, article[class*="prd"]')];
    for (const card of cards) {
      const a = card.querySelector('a.core') || card.querySelector('a[href$=".html"], a[href*=".html?"]');
      if (!a) continue;
      const href = a.getAttribute('href') || '';
      const sku = a.getAttribute('data-gtm-id') || a.getAttribute('data-ga4-item_id') || a.getAttribute('data-id') || card.getAttribute('data-sku') || (href.match(/-(\d{5,})\.html/) || [])[1];
      if (!sku || seen.has(sku)) continue;
      seen.add(sku);
      const txt = s => (card.querySelector(s)?.textContent || '').trim();
      const im = card.querySelector('img.img, img[data-src], img');
      const image = im ? (im.getAttribute('data-src') || im.getAttribute('src') || '') : '';
      const stars = txt('.stars');
      const express = !!card.querySelector('[aria-label*="Express" i], svg.xprss, [class*="xprss"], img[alt*="express" i]');
      const official = !!card.querySelector('.bdg._mall, [class*="_mall"], [aria-label*="Official" i]') || /المتجر الرسمي|Official Store/i.test(txt('.bdg, [class*="bdg"]'));
      out.push({
        pid: 'jumia:' + sku, sku,
        title: (txt('h3.name, .name') || a.getAttribute('data-gtm-name') || a.getAttribute('data-ga4-item_name') || im?.getAttribute('alt') || '').trim(),
        priceTxt: txt('.prc') || a.getAttribute('data-gtm-price') || a.getAttribute('data-ga4-price') || '',
        wasTxt: txt('.old'),
        image: /^https?:/.test(image) ? image : '',
        ratingTxt: stars, countTxt: (txt('.rev, [class*="rev"]').replace(stars, '').match(/\(([\d,٬]+)\)/) || [])[1] || '',
        sponsored: /برعاية|Sponsored|إعلان/i.test(txt('.tag, [class*="_sp"], [class*="sponsor"]')),
        unavailable: /غير متوفر|نفذت|out of stock/i.test(card.textContent),
        trusted: express || official ? true : null,
        url: new URL(href, 'https://www.jumia.com.eg').href.split('#')[0],
      });
    }
    return out;
  });
}
