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
    if (!st) return { status: 0, html: '', serverDown: true, error: 'سيرفر الأداة رد بـ ' + r.status + ' ' + (await r.text()).slice(0, 60) };
    return { status: +st, html: await r.text(), finalUrl: r.headers.get('x-final-url') || url };
  } catch (e) {
    return { status: 0, html: '', serverDown: true, error: 'سيرفر الأداة: ' + String(e.cause?.code || e.message).slice(0, 60) };
  }
}
// الصفحة الحقيقية دايماً كبيرة (أكتر من 100 ألف حرف). الصفحة الصغيرة اللي رجعت 200 = الموقع رجّع صفحة «اتأكد إنك مش روبوت» أو صفحة فاضية بدل المنتجات
const looksReal = r => r.status === 200 && r.html.length > 20000;
const pageTitle = html => ((html.match(/<title[^>]*>([^<]*)<\/title>/i) || [])[1] || '').replace(/\s+/g, ' ').trim().slice(0, 80);
const pageText = html => html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160);
// مرة واحدة بس. لو الموقع رفض مبنعيدش على طول (الطلبات المتلاحقة بعد الرفض بتخلي الموقع يشك أكتر):
// اللفّة نفسها بترجع للصفحة دي في آخرها بعد استراحة. بنعيد على طول بس لو سيرفر الأداة نفسه مردّش
// على GitHub: سيرفر الأداة بس (الطلب المباشر من GitHub أمازون بيرفضه دايماً ونون مبيردّش عليه خالص). على كمبيوتر البيت: مباشر، ولو اترفض سيرفر الأداة
// site.directFirst: موقع بيفتح من GitHub مباشرة ومش من سيرفر الأداة (بي تك): بنطلبه مباشرة الأول حتى على GitHub
export async function fetchHtml(url, site) {
  let r;
  if (!VIA) r = { ...(await directHtml(url)), via: 'direct' };
  else if (VIA.first && !site?.directFirst) {
    r = await serverHtml(url);
    if (r.serverDown) { await sleep(3000 + Math.random() * 3000); r = await serverHtml(url); }
    r.via = 'server';
  } else {
    r = { ...(await directHtml(url)), via: 'direct' };
    if (!looksReal(r) && !(r.status >= 400 && r.status < 500 && r.status !== 403 && r.status !== 429)) {
      await sleep(3000 + Math.random() * 3000);
      const s = await serverHtml(url);
      if (looksReal(s) || !r.status) r = { ...s, via: 'server' };
    }
  }
  if (r.status === 200 && !looksReal(r)) {
    const title = pageTitle(r.html), robot = /validateCaptcha|captcha|robot|continue shopping|automated access/i.test(r.html);
    const text = pageText(r.html).replace(/&nbsp;/g, ' ').trim();
    console.log(`  (صفحة صغيرة ${r.html.length} حرف من ${new URL(url).hostname}: «${title}» — ${text.length > 20 ? text.slice(0, 120) : 'مفيهاش كلام، أولها: ' + r.html.replace(/\s+/g, ' ').slice(0, 300)})`);
    Object.assign(r, { status: 0, html: '', error: robot ? 'الموقع طلب يتأكد إننا مش روبوت (مبنحاولش نعدّيها)' : 'الموقع رجّع صفحة فاضية من غير منتجات' });
  }
  return r;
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

// مواقع المنتجات فيها بتظهر بعد ما الصفحة تشتغل (راية): بنفتحها زي أي زاير في متصفح عادي (الجافاسكريبت شغال)،
// من غير صور ولا خطوط ولا فيديو (أخف عليهم وعلينا). مباشرة من الجهاز اللي شغال عليه اللفّة بس (سيرفر الأداة مبيشغّلش صفحات)
const LIVE = new WeakMap();
async function liveContext(context) {
  if (!LIVE.has(context)) LIVE.set(context, (async () => {
    const c = await context.browser().newContext({ locale: 'ar-EG', timezoneId: 'Africa/Cairo', userAgent: UA });
    await c.route('**/*', r => ['image', 'font', 'media'].includes(r.request().resourceType()) ? r.abort() : r.continue());
    return c;
  })());
  return LIVE.get(context);
}
async function getLivePage(context, url, site) {
  const page = await (await liveContext(context)).newPage();
  let status = 0;
  try { status = (await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 }))?.status() || 0; }
  catch (e) { await page.close(); return { ok: false, blocked: true, reason: /timeout/i.test(e.message) ? 'الموقع مردّش خالص' : 'الموقع مردّش (' + e.message.slice(0, 60) + ')' }; }
  const reason = await site.detectBlock(page, status);
  if (reason) { await page.close(); return { ok: false, blocked: true, reason, status }; }
  if (status >= 400) { await page.close(); return { ok: false, blocked: false, reason: 'HTTP ' + status, status }; }
  if (site.waitLive) await site.waitLive(page).catch(() => {});
  return { ok: true, page, status, via: 'live' };
}

// الصفحة: طلب + قراية + كشف المنع
export async function getPage(context, url, site) {
  if (site.live) return getLivePage(context, url, site);
  const r = await fetchHtml(url, site);
  if (!r.status) return { ok: false, blocked: true, reason: /^(سيرفر|الموقع)/.test(r.error) ? r.error : /timeout|abort/i.test(r.error) ? 'الموقع مردّش خالص' : 'الموقع مردّش (' + r.error + ')' };
  if (r.status === 403 || r.status === 429 || r.status === 503) {
    console.log(`  (الموقع رفض ${r.status}: «${pageTitle(r.html)}» — ${pageText(r.html).slice(0, 120)})`);
    return { ok: false, blocked: true, reason: 'الموقع رفض الطلب (' + r.status + ')', status: r.status };
  }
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
