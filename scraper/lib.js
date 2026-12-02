// أدوات مشتركة للّفّة: فتح المتصفح بلغة ومنطقة مصر، وقراية الأسعار، والتأخير بين الطلبات
import { chromium } from 'playwright';

export const sleep = ms => new Promise(r => setTimeout(r, ms));
// وقت بين الطلبات (بهدوء): من 4 لـ 7 ثواني
export const politeWait = () => sleep(4000 + Math.random() * 3000);

export async function openBrowser() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    locale: 'ar-EG',
    timezoneId: 'Africa/Cairo',
    geolocation: { latitude: 30.0444, longitude: 31.2357 },
    permissions: [],
    viewport: { width: 1366, height: 900 },
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
    extraHTTPHeaders: { 'Accept-Language': 'ar-EG,ar;q=0.9,en;q=0.8' },
  });
  // بنقفل تحميل الصور والفيديو والخطوط علشان نخفف الحمل على المواقع (لينك الصورة بيفضل موجود)
  await context.route('**/*', route => {
    const t = route.request().resourceType();
    if (t === 'media' || t === 'font' || t === 'image') return route.abort();
    return route.continue();
  });
  return { browser, context };
}

// بيحوّل "١٬٢٩٩٫٠٠ جنيه" أو "EGP 1,299.00" لرقم 1299
export function parsePrice(s) {
  if (s == null) return null;
  let t = String(s).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
  t = t.replace(/٬/g, ',').replace(/٫/g, '.');
  const m = t.match(/\d[\d,]*(?:\.\d+)?/);
  if (!m) return null;
  const n = parseFloat(m[0].replace(/,/g, ''));
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

export function parseRating(s) {
  if (s == null) return null;
  const t = String(s).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/٫/g, '.').replace(/,/g, '.');
  const m = t.match(/(\d(?:\.\d)?)/);
  if (!m) return null;
  const n = parseFloat(m[1]);
  return n > 0 && n <= 5 ? n : null;
}

export function parseCount(s) {
  if (s == null) return null;
  const t = String(s).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[٬,]/g, '');
  const k = /(\d+(?:\.\d+)?)\s*[kK]/.exec(t);
  if (k) return Math.round(parseFloat(k[1]) * 1000);
  const m = t.match(/\d+/);
  return m ? parseInt(m[0], 10) : null;
}

// بيفتح الصفحة، ولو الموقع منع أو طلّع captcha بيرجع blocked من غير ما يحاول يعدّي
export async function visit(page, url, site) {
  let resp;
  try {
    resp = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
  } catch (e) {
    return { ok: false, blocked: false, reason: 'timeout: ' + String(e.message).slice(0, 80) };
  }
  const status = resp ? resp.status() : 0;
  await sleep(2500);
  const blockReason = await site.detectBlock(page, status);
  if (blockReason) return { ok: false, blocked: true, reason: blockReason, status };
  return { ok: true, status };
}

export async function autoScroll(page, steps = 6) {
  for (let i = 0; i < steps; i++) {
    await page.mouse.wheel(0, 900);
    await sleep(500);
  }
}
