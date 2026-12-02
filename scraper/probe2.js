// تجربة 2: طلب عادي واحد لكل صفحة (من غير متصفح) علشان نعرف المنع من شبكة GitHub ولا من شكل المتصفح
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
const urls = [
  ['amazon-ar', 'https://www.amazon.eg/s?k=sony+headphones&language=ar_AE', /s-search-result/g],
  ['amazon-en', 'https://www.amazon.eg/s?k=sony+headphones&language=en_AE', /s-search-result/g],
  ['amazon-home', 'https://www.amazon.eg/', /nav-logo/g],
  ['noon-ar', 'https://www.noon.com/egypt-ar/search/?q=sony%20headphones', /\/p\//g],
  ['noon-en', 'https://www.noon.com/egypt-en/', /noon/g],
  ['jumia-ar', 'https://www.jumia.com.eg/ar/catalog/?q=sony+headphones', /class="prd/g],
  ['jumia-en', 'https://www.jumia.com.eg/catalog/?q=sony+headphones', /class="prd/g],
];
for (const [name, url, re] of urls) {
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept': 'text/html,application/xhtml+xml', 'Accept-Language': 'ar-EG,ar;q=0.9,en;q=0.8' }, redirect: 'follow', signal: AbortSignal.timeout(30000) });
    const html = await r.text();
    const title = (html.match(/<title[^>]*>([^<]*)/i) || [])[1] || '';
    const hits = (html.match(re) || []).length;
    console.log(`::notice title=${name}::status ${r.status} | title: ${title.trim().slice(0, 60)} | matches: ${hits} | bytes: ${html.length} | server: ${r.headers.get('server')}`);
  } catch (e) {
    console.log(`::notice title=${name}::error ${String(e.cause?.code || e.message).slice(0, 100)}`);
  }
  await new Promise(r => setTimeout(r, 5000));
}
