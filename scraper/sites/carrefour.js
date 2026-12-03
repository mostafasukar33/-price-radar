// كارفور مصر. الصفحة فيها بيانات مرتبة لكل منتج (جوه سكريبت الصفحة): الاسم والسعر والسعر قبل الخصم والصورة والبايع والمخزن.
// اتجرب 3 ديسمبر 2026: بيفتح من شبكة كلاود فلير (سيرفر الأداة)، ومن GitHub مباشرة بيرجّع صفحة فاضية (53 حرف)
export const id = 'carrefour';
export const name = 'كارفور';
export const host = 'www.carrefouregypt.com';

export const searchUrl = q => `https://www.carrefouregypt.com/mafegy/ar/search?keyword=${encodeURIComponent(q)}`;
export const ownsUrl = u => /(^|\.)carrefouregypt\.com$/.test(new URL(u).hostname);

export async function detectBlock(page, status) {
  const title = (await page.title().catch(() => '')) || '';
  const body = await page.evaluate(() => (document.body?.innerText || '').slice(0, 600)).catch(() => '');
  if (/Access Denied|Just a moment|Attention Required|captcha|Pardon Our Interruption/i.test(title + ' ' + body)) return 'الموقع طلب يتأكد إننا مش روبوت (مبنحاولش نعدّيها)';
  if (status === 403 || status === 429 || status === 503) return 'الموقع رفض الطلب (' + status + ')';
  return null;
}

export async function extractSearch(page) {
  return page.evaluate(() => {
    // البيانات جوه سكريبت الصفحة بعلامات تنصيص متداريّة (\") فبنرجّعها عادي ونقسم على كل منتج
    const H = document.documentElement.innerHTML.replace(/\\\\"/g, '"').replace(/\\"/g, '"');
    const out = [], seen = new Set();
    const parts = H.split('"productCompositeId":"');
    for (let i = 1; i < parts.length; i++) {
      const c = parts[i].slice(0, 4000), before = parts[i - 1].slice(-300);   // المخزن مكتوب قبل رقم المنتج على طول
      const f = k => { const m = c.match(new RegExp('"' + k + '":("([^"]*)"|[-\\d.]+|true|false)')); return m ? (m[2] ?? m[1]) : null; };
      const id = f('productId');
      if (!id || seen.has(id)) continue;
      seen.add(id);
      const price = +f('sellingPrice'), was = +f('markedPrice');
      const stock = (before.match(/"stockLevelStatus":"([^"]*)"/g) || []).pop() || '';
      const path = f('productUrl') || '';
      out.push({
        pid: 'carrefour:' + id, sku: id, title: f('productName') || '',
        priceTxt: price ? String(price) : '', wasTxt: was && was > price ? String(was) : '',
        image: (f('imageUrl') || '').replace(/\\u0026/g, '&'),
        ratingTxt: '', countTxt: '',
        sponsored: f('isSponsored') === 'true',
        unavailable: /outOfStock/i.test(stock),
        trusted: f('shopId') === '0000' || /^carrefour$/i.test(f('shopName') || '') ? true : null,
        url: path ? new URL(path, 'https://www.carrefouregypt.com').href : '',
      });
    }
    return out;
  });
}
