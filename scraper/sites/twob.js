// 2B (تو بي). متجر Magento 2. بيطلّع تحدي كلاود فلير «Just a moment» لأي سيرفر (اتجرب 8 ديسمبر 2026)، فهو زي جوميا:
// بيتقرا من كمبيوتر البيت بس (HOME_ONLY). القارئ مكتوب على شكل Magento 2 المعروف من غير ما نشوف الصفحة:
// li.product-item > .product-item-info > a.product-item-photo + img.product-image-photo + a.product-item-link (الاسم)
//   + .price-box[data-product-id] > [data-price-type="finalPrice"][data-price-amount] و[data-price-type="oldPrice"]
// ولو الشكل ده مش موجود: بيانات المنتجات المرتبة (application/ld+json) لو الصفحة فيها.
export const id = 'twob';
export const name = '2B';
export const host = '2b.com.eg';
export const homeOnly = true;

export const searchUrl = q => `https://2b.com.eg/ar/catalogsearch/result/?q=${encodeURIComponent(q)}`;
export const ownsUrl = u => /(^|\.)2b\.com\.eg$/.test(new URL(u).hostname);

export async function detectBlock(page, status) {
  const title = (await page.title().catch(() => '')) || '';
  const body = await page.evaluate(() => (document.body?.innerText || '').slice(0, 600)).catch(() => '');
  if (/Just a moment|Attention Required|Access Denied|captcha|cf-chl|Verifying your connection/i.test(title + ' ' + body)) return 'الموقع طلب يتأكد إننا مش روبوت (مبنحاولش نعدّيها)';
  if (status === 403 || status === 429 || status === 503) return 'الموقع رفض الطلب (' + status + ')';
  return null;
}

export async function extractSearch(page) {
  return page.evaluate(() => {
    const out = [], seen = new Set();
    const abs = u => { try { return u ? new URL(u, 'https://2b.com.eg').href : ''; } catch (e) { return ''; } };
    for (const card of document.querySelectorAll('li.product-item, .product-item-info, .item.product')) {
      if (card.matches('.product-item-info') && card.closest('li.product-item')) continue;   // نفس الكارت
      const a = card.querySelector('a.product-item-link') || card.querySelector('a.product-item-photo') || card.querySelector('a[href$=".html"], a[href*=".html?"]');
      if (!a) continue;
      const href = a.getAttribute('href') || '';
      const box = card.querySelector('.price-box[data-product-id], [data-product-id]');
      const idv = box?.getAttribute('data-product-id') || card.querySelector('input[name="product"]')?.value || card.querySelector('[data-product-sku]')?.getAttribute('data-product-sku') || (href.match(/\/([^/?#]+)\.html/) || [])[1];
      if (!idv || seen.has(idv)) continue;
      seen.add(idv);
      const amt = t => card.querySelector(`[data-price-type="${t}"][data-price-amount]`)?.getAttribute('data-price-amount') || '';
      const txt = s => (card.querySelector(s)?.textContent || '').trim();
      const im = card.querySelector('img.product-image-photo') || card.querySelector('img');
      const image = im ? (im.getAttribute('data-src') || im.getAttribute('data-original') || im.getAttribute('data-lazy') || im.getAttribute('src') || '') : '';
      const ratingPct = parseFloat((card.querySelector('.rating-result')?.getAttribute('title') || '').replace(/[^\d.]/g, ''));
      out.push({
        pid: 'twob:' + idv, sku: String(idv),
        title: (txt('a.product-item-link') || txt('.product-item-name') || im?.getAttribute('alt') || a.textContent || '').replace(/\s+/g, ' ').trim(),
        priceTxt: amt('finalPrice') || txt('.special-price .price') || txt('.price-final_price .price') || txt('.price'),
        wasTxt: amt('oldPrice') || txt('.old-price .price'),
        image: /^data:/.test(image) ? '' : abs(image),
        ratingTxt: ratingPct > 0 ? String(Math.round(ratingPct / 20 * 10) / 10) : '',
        countTxt: txt('.reviews-actions a, .product-reviews-summary .action.view'),
        sponsored: false,
        unavailable: !!card.querySelector('.stock.unavailable, .out-of-stock') || /غير متوفر|نفذت|نفدت|out of stock/i.test(txt('.stock, .actions-primary')),
        trusted: true,   // 2B بيبيع حاجته بنفسه
        url: abs(href).split('#')[0],
      });
    }
    if (out.length) return out;
    // احتياطي: بيانات المنتجات المرتبة في الصفحة (schema.org)
    const items = [];
    const walk = n => { if (!n || typeof n !== 'object') return; if (Array.isArray(n)) return n.forEach(walk); if (/Product/.test(n['@type'])) items.push(n); if (n.item) walk(n.item); for (const k of ['@graph', 'itemListElement']) if (n[k]) walk(n[k]); };
    for (const s of document.querySelectorAll('script[type="application/ld+json"]')) { try { walk(JSON.parse(s.textContent)); } catch (e) {} }
    for (const p of items) {
      const o = [].concat(p.offers || [])[0] || {}, url = abs(p.url || o.url);
      const idv = p.sku || p.productID || url;
      if (!url || !idv || seen.has(idv)) continue;
      seen.add(idv);
      out.push({ pid: 'twob:' + idv, sku: String(idv), title: String(p.name || '').trim(), priceTxt: String(o.price ?? o.lowPrice ?? ''), wasTxt: '', image: abs([].concat(p.image || [])[0]),
        ratingTxt: String(p.aggregateRating?.ratingValue || ''), countTxt: String(p.aggregateRating?.reviewCount || ''), sponsored: false,
        unavailable: /OutOfStock/i.test(o.availability || ''), trusted: true, url });
    }
    return out;
  });
}
