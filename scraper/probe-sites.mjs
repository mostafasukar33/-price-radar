// تجربة مواقع جديدة (بيشتغل على GitHub بس من probe.yml لما mode=sites): بيجيب صفحة بحث من كل موقع
// مباشرة ومن سيرفر الأداة، ويطبع شكلها (فين الأسامي والأسعار والصور) علشان نكتب كود القراية. مبيبعتش حاجة للأداة.
import { openBrowser, loadInto } from './lib.js';

const WORKER = process.env.WORKER || 'https://price-radar.mostafasukar33.workers.dev';
const Q = process.env.PROBE_QUERY || 'سماعات';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
const q = encodeURIComponent(Q);
// لكل لينك: شكل لينك المنتج في الموقع (علشان نطبع أول كارتين بالظبط)
const URLS = [
  [`https://btech.com/ar/s?q=${q}`, '/ar/p/', '/ar/p/'],
];

let TOKEN = null;
async function auth() {
  if (!TOKEN) TOKEN = (await (await fetch(process.env.ACTIONS_ID_TOKEN_REQUEST_URL + '&audience=price-radar', { headers: { Authorization: 'Bearer ' + process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN } })).json()).value;
  return 'Bearer ' + TOKEN;
}
async function get(url, via) {
  try {
    if (via === 'direct') {
      const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8', 'Accept-Language': 'ar-EG,ar;q=0.9,en;q=0.8' }, redirect: 'follow', signal: AbortSignal.timeout(30000) });
      return { status: r.status, html: await r.text(), fin: r.url };
    }
    const r = await fetch(WORKER + '/api/run/page?u=' + encodeURIComponent(url), { headers: { Authorization: await auth() }, signal: AbortSignal.timeout(45000) });
    const st = r.headers.get('x-site-status');
    return { status: st ? +st : 'server ' + r.status, html: await r.text(), fin: r.headers.get('x-final-url') || url };
  } catch (e) { return { status: 0, html: '', err: String(e.cause?.code || e.message).slice(0, 80) }; }
}

const { browser, context } = await openBrowser();
for (const [url, linkPat, needle] of URLS) for (const via of ['direct']) {
  const r = await get(url, via);
  const title = (r.html.match(/<title[^>]*>([^<]*)/i) || [])[1] || '';
  console.log(`\n######## ${via} ${url}\n   status=${r.status} len=${r.html.length} final=${r.fin || ''} title=«${title.trim().slice(0, 100)}» ${r.err || ''}`);
  if (r.html.length < 30000) { console.log('   أول الصفحة: ' + r.html.replace(/\s+/g, ' ').slice(0, 1500)); continue; }
  // كلمة search جوه كود الصفحة، ولينكات ملفات الجافاسكريبت، وحوالين رقم منتج معيّن
  const H = r.html;
  if (!linkPat) {
    console.log('   search: ' + JSON.stringify([...new Set(H.match(/[^"'`\s<>]{0,60}search[^"'`\s<>]{0,60}/gi) || [])].slice(0, 40)));
    console.log('   chunks: ' + JSON.stringify([...new Set(H.match(/\/_next\/static\/[^"'\s]+\.js/g) || [])].filter(x => /search|app\//i.test(x)).slice(0, 40)));
  }
  for (const k of ['"price', 'sellingPrice', 'offering_id', 'image']) { const i = H.indexOf(k, H.indexOf('/ar/p/')); if (i > 0) console.log(`   حوالين ${k}: ` + H.slice(Math.max(0, i - 900), i + 900).replace(/\s+/g, ' ')); }
  if (needle) { let i = -1, n = 0; while (n < 4 && (i = H.indexOf(needle, i + 1)) !== -1) { console.log(`   حوالين ${needle} (${n}): ` + H.slice(Math.max(0, i - 700), i + 900).replace(/\s+/g, ' ')); n++; } }
  const page = await loadInto(context, r.fin || url, r.html);
  const info = await page.evaluate(linkPat => {
    const H = document.documentElement.outerHTML;
    const count = s => { try { return document.querySelectorAll(s).length; } catch (e) { return 'x'; } };
    const sels = ['article', 'article.prd', 'a.core', '.product-item', 'li.product-item', '.product-item-info', '[data-product-id]', '[data-sku]', '[data-testid*="product"]', '[class*="product-card"]', '[class*="ProductCard"]', 'a[href*="/p/"]', 'a[href$=".html"]', '.price', '[class*="price"]', 'img'];
    const counts = Object.fromEntries(sels.map(s => [s, count(s)]));
    const ld = [...document.querySelectorAll('script[type="application/ld+json"]')].map(s => s.textContent.slice(0, 1500));
    const next = document.getElementById('__NEXT_DATA__');
    const scripts = [...document.scripts].map(s => (s.id || s.type || 'inline') + ':' + s.textContent.length).filter(x => !/:0$/.test(x)).slice(0, 40);
    // أول مكان فيه سعر بالجنيه
    const m = H.search(/(EGP|ج\.م|جنيه)\s*[\d٠-٩]|[\d٠-٩][\d٠-٩,.]*\s*(EGP|ج\.م|جنيه)/);
    // أول كارت منتج: أقرب عنصر فيه صورة واسم وسعر حوالين أول سعر
    let card = '';
    const priceEl = [...document.querySelectorAll('body *')].find(e => e.children.length === 0 && /(EGP|ج\.م|جنيه)/.test(e.textContent) && /[\d٠-٩]/.test(e.textContent));
    if (priceEl) { let e = priceEl; for (let i = 0; i < 8 && e.parentElement; i++) { e = e.parentElement; if (e.querySelector('img') && e.querySelector('a[href]') && e.outerHTML.length > 400) break; } card = e.outerHTML.slice(0, 5000); }
    const text = (document.body?.innerText || '').replace(/\s+/g, ' ').slice(0, 600);
    // أول كارتين: من لينك المنتج نطلع لفوق لحد عنصر فيه صورة وأرقام
    const cards = [];
    const seen = new Set();
    for (const a of [...document.querySelectorAll('a[href]')].filter(a => linkPat && a.getAttribute('href').includes(linkPat))) {
      const h = a.getAttribute('href'); if (seen.has(h)) continue; seen.add(h);
      let e = a; for (let i = 0; i < 7 && e.parentElement; i++) { if (e.querySelector('img') && /[\d٠-٩]{2,}/.test(e.textContent) && e.textContent.length > 30) break; e = e.parentElement; }
      const parts = [...e.querySelectorAll('[data-testid], a[href], s, del, [class*="price" i], [class*="rating" i], [class*="discount" i], [aria-label]')].map(x => `${x.tagName.toLowerCase()}${x.getAttribute('data-testid') ? '#' + x.getAttribute('data-testid') : ''}${x.getAttribute('aria-label') ? '[' + x.getAttribute('aria-label') + ']' : ''}${x.getAttribute('href') ? ' href=' + x.getAttribute('href') : ''} class=${(x.getAttribute('class') || '').split(' ').filter(c => /price|old|strike|line-through|discount|rating|star|sold|stock|badge|seller/i.test(c)).join(',')} «${x.textContent.trim().slice(0, 80)}»`);
      cards.push(parts.join('\n')); if (cards.length >= 3) break;
    }
    const forms = [...document.querySelectorAll('form')].map(f => f.outerHTML.slice(0, 600));
    const links = [...new Set([...document.querySelectorAll('a[href]')].map(a => a.getAttribute('href')))].slice(0, 60);
    const searchInputs = [...document.querySelectorAll('input[type="search"], input[name*="q" i], input[placeholder]')].map(i => i.outerHTML.slice(0, 300));
    return { cards, forms, links, searchInputs, counts, ld, next: next ? next.textContent.length + ' ' + next.textContent.slice(0, 2500) : null, scripts, priceCtx: m >= 0 ? H.slice(Math.max(0, m - 1500), m + 800) : null, card, text };
  }, linkPat).catch(e => ({ err: e.message }));
  await page.close();
  console.log('   ' + JSON.stringify(info.counts));
  console.log('   نص الصفحة: ' + info.text);
  console.log('   scripts: ' + JSON.stringify(info.scripts));
  for (const l of info.ld || []) console.log('   LD: ' + l.replace(/\s+/g, ' ').slice(0, 1200));
  if (info.next) console.log('   NEXT: ' + info.next.replace(/\s+/g, ' '));
  for (const c of info.cards || []) console.log('   --- كارت منتج:\n' + c);
  if (!linkPat) { console.log('   forms: ' + JSON.stringify(info.forms)); console.log('   inputs: ' + JSON.stringify(info.searchInputs)); console.log('   links: ' + JSON.stringify(info.links)); }
  if (!(info.cards || []).length) console.log('   --- كارت:\n' + (info.card || '(مفيش)').slice(0, 3000));
  if (!info.card && info.priceCtx) console.log('   --- حوالين أول سعر:\n' + info.priceCtx);
}
await browser.close();
