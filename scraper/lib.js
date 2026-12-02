// أدوات مشتركة للّفّة: طلب الصفحة بلغة ومنطقة مصر، وقرايتها بـ Chromium (Playwright)، وقراية الأسعار، والتأخير بين الطلبات
import { chromium } from 'playwright';

export const sleep = ms => new Promise(r => setTimeout(r, ms));
// وقت بين الطلبات (بهدوء): من 6 لـ 10 ثواني
export const politeWait = () => sleep(6000 + Math.random() * 4000);

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';

// متصفح بلغة ومنطقة مصر، الجافاسكريبت بتاع المواقع مقفول، ومفيش أي تحميل غير الصفحة نفسها
export async function openBrowser() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ locale: 'ar-EG', timezoneId: 'Africa/Cairo', javaScriptEnabled: false, userAgent: UA });
  return { browser, context };
}

// طلب عادي للصفحة من الجهاز اللي شغال عليه اللفّة (زي أي زاير). لو الموقع منع أو طلّع captcha منحاولش نعدّيه
async function directHtml(url) {
  try {
    const r = await fetch(url, {
      headers: { 'User-Agent': UA, 'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8', 'Accept-Language': 'ar-EG,ar;q=0.9,en;q=0.8' },
      redirect: 'follow', signal: AbortSignal.timeout(30000),
    });
    return { status: r.status, html: await r.text(), finalUrl: r.url };
  } catch (e) {
    return { status: 0, html: '', error: String(e.cause?.code || e.message).slice(0, 80) };
  }
}

// طلب الصفحة عن طريق سيرفر الأداة (شبكة كلاود فلير): أمازون ونون بيقفلوا على سيرفرات GitHub وبيفتحوا من هناك
let VIA = null;   // { worker, auth, first }
export function usePageServer(worker, auth, first) { VIA = { worker, auth, first }; }
async function serverHtml(url) {
  try {
    const r = await fetch(VIA.worker + '/api/run/page?u=' + encodeURIComponent(url), { headers: { Authorization: await VIA.auth() }, signal: AbortSignal.timeout(45000) });
    const st = r.headers.get('x-site-status');
    if (!st) return { status: 0, html: '', error: 'سيرفر الأداة رد بـ ' + r.status + ' ' + (await r.text()).slice(0, 60) };
    return { status: +st, html: await r.text(), finalUrl: r.headers.get('x-final-url') || url };
  } catch (e) {
    return { status: 0, html: '', error: 'سيرفر الأداة: ' + String(e.cause?.code || e.message).slice(0, 60) };
  }
}
// الصفحة الحقيقية دايماً كبيرة (أكتر من 100 ألف حرف). الصفحة الصغيرة اللي رجعت 200 = الموقع رجّع صفحة فاضية بدل المنتجات
const looksReal = r => r.status === 200 && r.html.length > 20000;
// بيجرب أكتر من طريق: على GitHub سيرفر الأداة الأول (ومرة كمان لو مفتحتش) وبعدين طلب مباشر، وعلى كمبيوتر البيت العكس
export async function fetchHtml(url) {
  const ways = !VIA ? ['direct'] : VIA.first ? ['server', 'server', 'direct'] : ['direct', 'server'];
  let first = null;
  for (let i = 0; i < ways.length; i++) {
    if (i) await sleep(3000 + Math.random() * 3000);
    const r = ways[i] === 'server' ? await serverHtml(url) : await directHtml(url);
    r.via = ways[i];
    if (looksReal(r) || (r.status >= 400 && r.status < 500 && r.status !== 403 && r.status !== 429)) return r;   // 404 مثلاً: المنتج اتشال، مفيش داعي نعيد
    if (r.status === 200) Object.assign(r, { status: 0, error: 'الموقع رجّع صفحة فاضية (' + r.html.length + ' حرف)', html: '' });
    first = first || r;
  }
  return first;
}

// بيفتح الـ HTML اللي جالنا جوه Chromium على نفس عنوانه (من غير ما يطلب أي حاجة تانية من الموقع) ويقرا منه
export async function loadInto(context, url, html) {
  const page = await context.newPage();
  await page.route('**/*', route => route.request().url() === url
    ? route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html })
    : route.abort());
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {});
  return page;
}

// الصفحة: طلب + قراية + كشف المنع
export async function getPage(context, url, site) {
  const r = await fetchHtml(url);
  if (!r.status) return { ok: false, blocked: true, reason: /^(سيرفر|الموقع رجّع)/.test(r.error) ? r.error : /timeout|abort/i.test(r.error) ? 'الموقع مردّش خالص (بيقفل الطلب من غير رد)' : 'الموقع مردّش (' + r.error + ')' };
  if (r.status === 403 || r.status === 429 || r.status === 503) return { ok: false, blocked: true, reason: 'الموقع منع (HTTP ' + r.status + ')', status: r.status };
  const page = await loadInto(context, r.finalUrl || url, r.html);
  const reason = await site.detectBlock(page, r.status);
  if (reason) { await page.close(); return { ok: false, blocked: true, reason, status: r.status }; }
  if (r.status >= 400) { await page.close(); return { ok: false, blocked: false, reason: 'HTTP ' + r.status, status: r.status }; }
  return { ok: true, page, status: r.status, via: r.via };
}

// بيحوّل "١٬٢٩٩٫٠٠ جنيه" أو "EGP 1,299.00" لرقم 1299
export function parsePrice(s) {
  if (s == null) return null;
  let t = String(s).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
  t = t.replace(/٬/g, ',').replace(/٫/g, '.').replace(/ /g, ' ');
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
  const k = /(\d+(?:\.\d+)?)\s*(?:[kK]|ألف)/.exec(t);
  if (k) return Math.round(parseFloat(k[1]) * 1000);
  const m = t.match(/\d+/);
  return m ? parseInt(m[0], 10) : null;
}
