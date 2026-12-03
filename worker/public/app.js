// رادار العروض — الشاشات (من غير مكتبات)
const K = window.__K || '';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SITES = { amazon: 'أمازون', noon: 'نون', jumia: 'جوميا', btech: 'بي تك', carrefour: 'كارفور' };
const HOSTS = /^(www\.)?(amazon\.eg|noon\.com|jumia\.com\.eg|btech\.com|carrefouregypt\.com)$/;
const fmt = n => Math.round(n).toLocaleString('en-US');
const safeUrl = u => { try { const x = new URL(u); return x.protocol === 'https:' && HOSTS.test(x.hostname) ? x.href : '#'; } catch (e) { return '#'; } };
const safeImg = u => { try { const x = new URL(u); return x.protocol === 'https:' ? x.href : ''; } catch (e) { return ''; } };
let D = null, S = null, tab = 'deals', pushState = 'unknown';
// الموقع المختار في العروض (الكل أو موقع واحد)، والأداة بتفتكره
let siteSel = (() => { try { return localStorage.getItem('site') || 'all'; } catch (e) { return 'all'; } })();

function ago(ts) {
  const m = Math.max(0, Math.round((Date.now() - ts) / 60000));
  if (m < 1) return 'دلوقتي';
  if (m === 1) return 'من دقيقة';
  if (m === 2) return 'من دقيقتين';
  if (m < 11) return `من ${m} دقايق`;
  if (m < 60) return `من ${m} دقيقة`;
  const h = Math.round(m / 60);
  if (h === 1) return 'من ساعة';
  if (h === 2) return 'من ساعتين';
  if (h < 11) return `من ${h} ساعات`;
  if (h < 24) return `من ${h} ساعة`;
  const d = Math.round(h / 24);
  return d === 1 ? 'من يوم' : d === 2 ? 'من يومين' : `من ${d} أيام`;
}
function toast(t, ms = 2600) { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => el.hidden = true, ms); }

async function api(path, body) {
  const r = await fetch(path + (path.includes('?') ? '&' : '?') + 'k=' + encodeURIComponent(K), body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {});
  const j = await r.json().catch(() => ({ ok: false, error: 'مفيش رد' }));
  if (!r.ok && j.ok === undefined) j.ok = false;
  return j;
}

async function load() {
  if (!K) {
    // لو الأيقونة اتفتحت من غير المفتاح: يلزق اللينك مرة واحدة ويتحفظ على الموبايل
    $('#main').innerHTML = `<form class="form" id="kform"><div style="text-align:center;font-size:34px">🔑</div>
      <h3 style="text-align:center">ألزق اللينك اللي اتبعتلك هنا مرة واحدة بس</h3>
      <label class="field"><input type="text" id="kin" placeholder="https://price-radar…/?k=…" autocomplete="off" autocapitalize="off" spellcheck="false" dir="ltr"></label>
      <button class="btn">افتح</button><div class="err" id="kerr"></div></form>`;
    $('#lastRun').textContent = '';
    $('#kform').onsubmit = e => {
      e.preventDefault();
      const v = $('#kin').value.trim(), m = v.match(/[?&]k=([^&#\s]+)/), k = m ? decodeURIComponent(m[1]) : (/^[\w-]{10,}$/.test(v) ? v : '');
      if (!k) { $('#kerr').textContent = 'ده مش اللينك، ألزق اللينك كله'; return; }
      try { localStorage.setItem('k', k); } catch (x) {}
      location.replace('/?k=' + encodeURIComponent(k));
    };
    return;
  }
  const j = await api('/api/app');
  if (!j.ok) { $('#view').innerHTML = `<div class="empty"><div class="big">⚠️</div><p>${esc(j.error || 'حصلت مشكلة، جرّب تاني')}</p></div>`; return; }
  D = j; S = S || JSON.parse(JSON.stringify(j.settings));
  render();
}

// ---------- الشاشة الرئيسية ----------
const CAT_ICON = { phones: '📱', laptops: '💻', audio: '🎧', kitchen: '🍳', grocery: '🛒', appliances: '🧺', tv: '📺', beauty: '💄', fashion: '👕', gaming: '🎮', home: '🛋️', kids: '🧸', sports: '⚽', want: '🔎' };
// صورة المنتج، ولو مفيش صورة (أو الصورة مفتحتش) أيقونة القسم
const realImg = u => /placeholder|\.svg(\?|$)/i.test(u || '') ? '' : safeImg(u);
const thumb = (u, cat) => { const i = realImg(u), ph = `<span class="ph">${CAT_ICON[cat] || '📦'}</span>`; return `<div class="thumb">${i ? `<img src="${esc(i)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'ph',textContent:'${CAT_ICON[cat] || '📦'}'}))">` : ph}</div>`; };
// الوقت بالساعة (للراحة)
const clock = ts => { const d = new Date(ts), h = d.getHours(); return `${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${h < 12 ? 'الصبح' : 'بالليل'}`; };

// الموقع «مقفول» بس لو رفض لفّتين ورا بعض، أو بقاله أكتر من ساعة ونص متقراش. أمازون بيرفض لفّة من كل 4–5 لوحده
// وبيرجع يفتح اللفّة اللي بعدها، فلفّة واحدة رفضت = أسعاره لسه جديدة (من نص ساعة) ومش محتاجين نقلق
const siteDown = st => !!st && !st.ok && ((st.fails || 0) >= 2 || !st.lastOk || Date.now() - st.lastOk > 90 * 60e3);

function render() {
  const lr = D.lastRun;
  const on = Object.keys(SITES).filter(s => D.settings.sites[s]);
  const siteMark = s => { const st = D.sites[s]; return !st ? `<span>${SITES[s]}</span>` : !siteDown(st) ? `<span class="ok">${SITES[s]} ✓</span>` : `<span class="off">${SITES[s]} ✗</span>`; };
  // لو المواقع كتير: عدد اللي شغالين ✓ واسم اللي واقع بس (علشان السطر ميطولش)
  const down = on.filter(s => siteDown(D.sites[s])), up = on.filter(s => D.sites[s] && !siteDown(D.sites[s]));
  const marks = on.length <= 2 ? on.map(siteMark) : [up.length ? `<span class="ok">${up.length === on.length ? 'كل المواقع' : up.length === 1 ? SITES[up[0]] : up.length + ' مواقع'} ✓</span>` : '', ...down.map(siteMark)].filter(Boolean);
  $('#lastRun').innerHTML = (lr ? `آخر لفّة ${ago(lr.at)}` : 'أول لفّة لسه مجتش') + (lr ? marks.map(x => ' · ' + x).join('') : '');
  renderNotices();
  const deals = D.items.filter(it => it.v !== 'ign').length;
  document.querySelectorAll('.tabs button').forEach(b => {
    b.classList.toggle('on', b.dataset.tab === tab);
    const n = b.dataset.tab === 'watch' ? D.watch.length : deals;
    b.innerHTML = (b.dataset.tab === 'watch' ? '👁 بتابعها' : '🏷️ العروض') + (n ? ` <span class="n">${n}</span>` : '');
  });
  if (tab === 'watch') renderWatch(); else renderDeals();
}

function renderNotices() {
  const out = [], inst = installCard();
  if (inst) out.push(inst);
  for (const s of Object.keys(SITES).filter(s => D.settings.sites[s] && siteDown(D.sites[s]))) {
    const st = D.sites[s];
    out.push(`<div class="notice">⚠ <b>${SITES[s]} مقفول دلوقتي</b> — ${esc((st.reason || 'الموقع منع القراية').replace(/ — بنسيبه.*$/, ''))}.
      ${st.restUntil ? `هنرجعله لوحدنا الساعة ${clock(st.restUntil)}.` : 'هنجرّب تاني اللفّة الجاية.'}${st.lastOk ? ` <span class="sub">(آخر مرة اتقرى ${ago(st.lastOk)})</span>` : ''}</div>`);
  }
  const mine = !D.readOnly || D.guest;   // الضيف كمان بيفعّل الإشعارات على موبايله
  if (mine && pushState === 'off') out.push(`<div class="notice info"><span>🔔 فعّل الإشعارات علشان العرض يوصلك أول ما يظهر</span><button class="btn small" id="pushBtn">فعّل</button></div>`);
  if (mine && pushState === 'denied') out.push(`<div class="notice info">🔕 الإشعارات مقفولة من الموبايل: الإعدادات ← الإشعارات ← رادار العروض.</div>`);
  if (pushState === 'unsupported-ios-browser' && !inst) out.push(`<div class="notice info">📲 علشان الإشعارات: زرار المشاركة <b>⎋</b> ← <b>إضافة للشاشة الرئيسية</b>، وافتح من الأيقونة.</div>`);
  $('#notices').innerHTML = out.join('');
  const pb = $('#pushBtn'); if (pb) pb.onclick = enablePush;
  bindInstall();
}

// ---------- التثبيت على الموبايل ----------
// أندرويد (كروم/سامسونج): زرار «ثبّت» بيطلّع رسالة التثبيت بتاعة الموبايل على طول، والأيقونة بتفتح الأداة بالمفتاح من غير لينكات.
// برامج زي فيسبوك وإنستجرام بتفتح اللينك جوّاها (مبتعرفش تثبّت) ← زرار «افتح في كروم». الآيفون مفيهوش زرار: بنقوله يعمل إيه
const isAndroid = /Android/i.test(navigator.userAgent);
const inApp = /FBAN|FBAV|FB_IAB|Instagram|Line\/|; wv\)|Snapchat|musical_ly|TikTok/i.test(navigator.userAgent);
let installed = false, bipWait = true;
setTimeout(() => { bipWait = false; if (D) renderNotices(); }, 2500);   // نستنى كروم شوية قبل ما نقول «من القايمة»
window.__onBip = () => { if (D) renderNotices(); };
window.addEventListener('appinstalled', () => { installed = true; window.__bip = null; if (D) renderNotices(); });
const noInstall = () => { try { return localStorage.getItem('noInstall') === '1'; } catch (e) { return false; } };
function installCard() {
  if (standalone || noInstall()) return '';
  const box = (title, hint, btn) => `<div class="install"><img src="/icon-192.png" alt=""><div class="tx"><b>${title}</b><small>${hint}</small></div>${btn}<button class="x" id="instNo" aria-label="اقفل">×</button></div>`;
  if (installed) return box('اتثبتت ✓', 'هتلاقي أيقونة «رادار العروض» على الشاشة الرئيسية، افتحها من هناك على طول', '');
  const hint = 'أيقونة على الشاشة الرئيسية، تفتح العروض على طول';
  if (window.__bip) return box('نزّل الأداة على موبايلك', hint, '<button class="btn" id="instBtn">📲 ثبّت</button>');
  if (isAndroid && inApp) return box('نزّل الأداة على موبايلك', 'افتحها في كروم الأول، وهتلاقي زرار «ثبّت»', `<a class="btn" href="intent://${location.host}/?k=${encodeURIComponent(K)}#Intent;scheme=https;package=com.android.chrome;end">افتح في كروم</a>`);
  if (isAndroid && !bipWait) return box('نزّل الأداة على موبايلك', 'من النقط التلاتة <b>⋮</b> اللي فوق اختار «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية»', '');
  if (isIOS) return box('نزّل الأداة على موبايلك', 'دوس على زرار المشاركة <b>⎋</b> اللي تحت، وبعدين «إضافة إلى الشاشة الرئيسية»', '');
  return '';
}
function bindInstall() {
  const b = $('#instBtn'), x = $('#instNo');
  if (x) x.onclick = () => {
    const was = installed; installed = false;
    try { localStorage.setItem('noInstall', '1'); } catch (e) {}
    renderNotices();
    if (!was) toast('ماشي، لو عاوزها بعدين: من قايمة المتصفح ← «إضافة إلى الشاشة الرئيسية»', 4000);
  };
  if (b) b.onclick = async () => {
    const e = window.__bip; if (!e) return;
    e.prompt();
    const r = await e.userChoice.catch(() => null);
    window.__bip = null;
    if (r && r.outcome === 'accepted') installed = true;
    renderNotices();
  };
}

// السبب بكلام قصير يتقري في سطر واحد
const shortWhy = w => w.replace(/^[✔⚠]\s*/, '')
  .replace(/^أقل من متوسط الشهر \([\d,]+ ج\) بـ (\d+)%$/, 'أقل من متوسط سعره في الشهر بـ $1%')
  .replace(/^أقل من السعر اللي كان قبل ما يعلى \([\d,]+ ج\) بـ (\d+)%$/, 'أقل من سعره العادي بـ $1%')
  .replace(/^الخصم اللي الموقع كاتبه \((\d+)%\) مبالغ فيه.*$/, 'الموقع كاتب خصم $1% وده مبالغ فيه');

// كارت العرض: الصورة، الاسم، السعر، أهم سببين، وتحت الموقع والتقييم. الكارت كله بيفتح المنتج
function card(it) {
  const why = it.why || [];
  const warn = why.find(w => w.startsWith('⚠'));
  const trusted = it.tr === true || why.some(w => w.includes('بايع موثوق'));
  const reasons = why.filter(w => w.startsWith('✔') && !w.includes('بايع موثوق')).map(shortWhy).slice(0, 2);
  // السعر المشطوب بيظهر بس لو خصم الموقع حقيقي. لو مبالغ فيه بنشيله ونكتب الخصم الحقيقي (مقارنة بمتوسط سعره)
  const real = it.real != null && !it.collecting ? Math.round(it.real * 100) : 0;
  const shown = it.was && !warn ? Math.round((it.was - it.price) / it.was * 100) : 0;
  const off = shown || real;
  const meta = [SITES[it.site], it.rating ? `⭐ ${it.rating}` : '', trusted ? '✓ بايع موثوق' : '', it.collecting ? 'جديد علينا' : ''].filter(Boolean).join(' · ');
  return `<a class="deal ${it.v}" href="${esc(safeUrl(it.url))}" target="_blank" rel="noopener noreferrer">
    ${thumb(it.image, it.cat)}
    <div class="info">
      <div class="t">${esc(it.title)}</div>
      <div class="pr"><b>${fmt(it.price)} ج</b>${shown ? `<s>${fmt(it.was)}</s>` : ''}${off >= 1 ? `<span class="off">-${off}%</span>` : ''}</div>
      ${reasons.map(r => `<div class="why">${esc(r)}</div>`).join('')}
      ${warn ? `<div class="why w">${esc(shortWhy(warn))}</div>` : ''}
      <div class="meta">${esc(meta)}</div>
    </div></a>`;
}

function renderDeals() {
  const rank = (a, b) => (b.real ?? b.shown ?? 0) - (a.real ?? a.shown ?? 0);
  // صف المواقع: الكل + كل موقع شغال وجنبه عدد عروضه. الموقع المختار بيعرض عروضه هو بس
  const on = Object.keys(SITES).filter(s => D.settings.sites[s]);
  if (siteSel !== 'all' && !on.includes(siteSel)) siteSel = 'all';
  const deals = s => D.items.filter(it => it.v !== 'ign' && (s === 'all' || it.site === s)).length;
  const chip = (s, label) => `<button class="${siteSel === s ? 'on' : ''}${s !== 'all' && !deals(s) ? ' zero' : ''}" data-site="${s}">${label}<span class="n">${deals(s)}</span></button>`;
  const bar = on.length > 1 ? `<div class="sites" role="tablist">${chip('all', 'الكل')}${on.map(s => chip(s, SITES[s])).join('')}</div>` : '';
  const items = D.items.filter(it => siteSel === 'all' || it.site === siteSel);
  const hot = items.filter(it => it.v === 'hot').sort(rank), good = items.filter(it => it.v === 'good').sort(rank);
  const ignAll = items.filter(it => it.v === 'ign').sort((a, b) => b.at - a.at), ign = ignAll.slice(0, 60);
  let h = '';
  if (hot.length) h += `<h2 class="sec">🔥 لقطات — تستاهل</h2>` + hot.map(card).join('');
  if (good.length) h += `<h2 class="sec">✅ عروض كويسة</h2>` + good.map(card).join('');
  if (!hot.length && !good.length) {
    h = siteSel !== 'all' ? `<div class="empty"><div class="big">🔍</div><p><b>مفيش عروض من ${SITES[siteSel]} دلوقتي</b></p>
      <p>${D.sites[siteSel]?.lastOk ? `آخر مرة اتقرى ${ago(D.sites[siteSel].lastOk)}. أول ما حاجة فيه تنزل بجد هتظهر هنا.` : 'لسه بنجمع أسعاره. العروض بتبدأ تظهر بعد كام يوم من أول قراية.'}</p></div>`
      : `<div class="empty"><div class="big">🔍</div><p><b>مفيش عروض تستاهل دلوقتي</b></p>
      <p>${D.tracked ? `بنراقب أسعار <b>${fmt(D.tracked)}</b> منتج. أول ما حاجة تنزل بجد هتظهر هنا.` : 'أول ما اللفّة تجيب أسعار هتظهر هنا.'}</p></div>`;
  }
  if (ign.length) {
    const n = ignAll.length;
    h += `<details class="ignored"><summary>🚫 ${n} ${n === 1 ? 'عرض اتطنّش' : n <= 10 ? 'عروض اتطنّشت' : 'عرض اتطنّشوا'} — شوف ليه</summary>${ign.map(it => `
      <a class="ign" href="${esc(safeUrl(it.url))}" target="_blank" rel="noopener noreferrer">${thumb(it.image, it.cat)}
        <div class="info"><div class="t">${esc(it.title)}</div>
        <div class="m">${fmt(it.price)} ج${it.was ? ` <s>${fmt(it.was)}</s>` : ''} · ${SITES[it.site]}</div>
        <div class="r">${esc(it.reason)}</div></div></a>`).join('')}${n > ign.length ? `<div class="ign more">ودول آخر ${ign.length} بس</div>` : ''}</details>`;
  }
  $('#view').innerHTML = bar + h;
  document.querySelectorAll('.sites [data-site]').forEach(b => b.onclick = () => {
    siteSel = b.dataset.site; try { localStorage.setItem('site', siteSel); } catch (e) {}
    renderDeals(); window.scrollTo({ top: 0 });
  });
}

// ---------- بتابعها ----------
function renderWatch() {
  let h = '';
  for (const w of D.watch) {
    const reached = w.price != null && w.price <= w.target;
    const pct = w.price != null ? Math.max(4, Math.min(100, Math.round(w.target / w.price * 100))) : 0;
    h += `<div class="wcard ${reached ? 'reached' : ''}">
      <a class="top-row" href="${esc(safeUrl(w.url))}" target="_blank" rel="noopener noreferrer">${thumb(w.image, '')}
        <div class="info"><div class="t">${esc(w.title || 'لسه بنقرا المنتج… هيظهر بعد اللفّة الجاية')}</div>
        <div class="pr">${w.price != null ? `<b>${fmt(w.price)} ج</b>` : '<span class="sub">السعر: لسه</span>'}<span class="tgt">عاوزه بـ ${fmt(w.target)} ج</span></div></div></a>
      ${w.price != null ? `<div class="bar"><span style="width:${pct}%"></span></div>` : ''}
      <div class="foot"><span class="${reached ? 'good' : 'sub'}">${w.price == null ? '' : reached ? '✓ وصل للسعر اللي عاوزه' : `باقي ${fmt(w.price - w.target)} ج`}${w.low && w.price != null && w.low < w.price ? ` · أقل سعر شفناه ${fmt(w.low)} ج` : ''}</span>
        <span class="sub">${w.err ? `<span class="bad">آخر محاولة: ${esc(w.err)}</span>` : w.checked ? `${SITES[w.site]} · اتشيّك ${ago(w.checked)}` : SITES[w.site]}</span>
        ${D.readOnly ? '' : `<button class="link" data-del="${esc(w.id)}">شيل</button>`}</div></div>`;
  }
  const form = `<form class="form" id="wform">
    <label class="field"><span>لينك المنتج من أمازون أو نون</span><input type="url" id="wurl" placeholder="ألزق اللينك هنا" required></label>
    <label class="field"><span>السعر اللي عاوزه (جنيه)</span><input type="number" id="wtarget" inputmode="numeric" min="1" placeholder="مثلاً 12000" required></label>
    <button class="btn">تابع وابعتلي إشعار أول ما يوصله</button>
    <div class="err" id="werr"></div></form>`;
  if (D.guest) { $('#view').innerHTML = h || `<div class="empty slim"><div class="big">👁</div><p>مفيش منتجات بنتابعها دلوقتي.</p></div>`; return; }
  if (!D.watch.length) h = `<div class="empty slim"><div class="big">👁</div><p>ألزق لينك أي منتج وحط السعر اللي عاوزه، وأول ما يوصله هيجيلك إشعار.</p></div>` + form;
  else h += `<details class="addw"><summary>➕ تابع منتج جديد</summary>${form}</details>`;
  $('#view').innerHTML = h;
  $('#wform').onsubmit = async e => {
    e.preventDefault();
    const r = await api('/api/watch', { url: $('#wurl').value, target: $('#wtarget').value });
    if (!r.ok) { $('#werr').textContent = r.error || 'حصلت مشكلة'; return; }
    D.watch = r.watch; toast('تمام ✓ هنشيّك عليه كل لفّة'); render();
  };
  document.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
    const r = await api('/api/watch/delete', { id: b.dataset.del });
    if (r.ok) { D.watch = r.watch; render(); }
  });
}

// ---------- الإعدادات ----------
const CATS = [['phones', 'موبايلات وتابلت'], ['laptops', 'لابتوب وكمبيوتر'], ['audio', 'سماعات وساعات ذكية'], ['kitchen', 'أجهزة المطبخ'], ['grocery', 'سوبر ماركت'], ['appliances', 'أجهزة كبيرة (تلاجة/غسالة/تكييف)'], ['tv', 'تلفزيونات'], ['beauty', 'عناية وتجميل وبرفانات'], ['fashion', 'ملابس وأحذية'], ['gaming', 'بلايستيشن وألعاب'], ['home', 'البيت والمفروشات'], ['kids', 'أطفال'], ['sports', 'رياضة']];
const sw = (id, on, ro) => `<label class="switch"><input type="checkbox" data-k="${id}" ${on ? 'checked' : ''} ${ro ? 'disabled' : ''}><span></span></label>`;
const seg = (id, opts, cur, ro) => `<div class="seg" data-seg="${id}">${opts.map(([v, l]) => `<button type="button" data-v="${v}" class="${String(v) === String(cur) ? 'on' : ''}" ${ro ? 'disabled' : ''}>${l}</button>`).join('')}</div>`;

// المنبّه: علشان اللفّة تيجي كل نص ساعة في ميعادها (جدول GitHub لوحده بيتأخر)
function alarmGroup() {
  const A = D.alarm || {};
  if (D.readOnly || !A.tokenUrl) return '';
  if (!A.on) return `<div class="group" id="alarm"><h2>⏰ المنبّه</h2>
    <div class="sub" style="padding:0 14px 8px">علشان اللفّة تيجي كل نص ساعة في ميعادها بالظبط. بيتعمل مرة واحدة:</div>
    <div class="item"><div class="lbl">1. اعمل مفتاح من GitHub<small>الصفحة هتفتح متظبطة. تحت Repository access اختار «Only select repositories» واختار <b dir="ltr">-price-radar</b>، وبعدين انزل لتحت ودوس Generate token وانسخ المفتاح</small></div><a class="btn small" href="${esc(A.tokenUrl)}" target="_blank" rel="noopener noreferrer">افتح</a></div>
    <div class="item" style="display:block"><div class="lbl">2. الزق المفتاح هنا<small>بيتحفظ في السيرفر بتاعك بس، ومبيظهرش تاني لأي حد</small></div></div>
    <div class="addword"><input type="password" id="ghTok" dir="ltr" placeholder="github_pat_..." autocomplete="off" autocapitalize="off" spellcheck="false"><button class="btn small" id="ghSave">احفظ</button></div>
  </div>`;
  const last = A.last ? (A.last.ok ? `✓ آخر لفّة شغّلها ${ago(A.last.at)}` : `⚠ ${esc(A.last.msg || 'حصلت مشكلة')} (${ago(A.last.at)})`) : 'لسه مشغّلش لفّة';
  return `<div class="group" id="alarm"><h2>⏰ المنبّه</h2>
    <div class="item"><div class="lbl">مفتاح GitHub<small>${last}${A.tickAt ? ` · آخر خبطة ${ago(A.tickAt)}` : ''}</small></div><button class="link" id="ghDel">شيل</button></div>
    <div class="item" style="display:block"><div class="lbl">3. لينك المنبّه<small>انسخه وحطه في موقع cron-job.org يتنفّذ كل 10 دقايق (اللفّة نفسها بتحصل كل نص ساعة بس)</small></div>
      <div class="codebox" dir="ltr">${esc(A.url || '')}</div>
      <div style="display:flex;gap:8px;margin-top:8px"><button class="btn small" id="ghCopy">انسخ اللينك</button><a class="btn small ghost" href="https://console.cron-job.org/jobs/create" target="_blank" rel="noopener noreferrer">افتح cron-job.org</a></div></div>
  </div>`;
}

// لينك لحد تاني: بيشوف العروض وبيوصله الإشعارات، ومبيغيّرش حاجة
function shareGroup() {
  if (!D.share) return '';
  return `<div class="group" id="share"><h2>📤 ابعت الأداة لحد</h2>
    <div class="item" style="display:block"><div class="lbl">لينك ليه هو<small>بيشوف العروض وبيوصله الإشعارات، ومبيقدرش يغيّر أي حاجة عندك. أول ما يفتحه على أندرويد هيلاقي زرار «📲 ثبّت»</small></div>
      <div class="codebox" id="shareBox" dir="ltr">${esc(D.share)}</div>
      <div style="display:flex;gap:8px;margin-top:8px"><button class="btn small" id="shareSend">📤 ابعته</button><button class="btn small ghost" id="shareCopy">انسخ</button></div></div>
  </div>`;
}
const SHARE_TEXT = 'رادار العروض 📡 بيلف على أمازون ونون وجوميا وبي تك وكارفور ويطلّعلك العروض الحقيقية بس. افتح اللينك ودوس «ثبّت»:';
async function copyText(t, box) {
  try { await navigator.clipboard.writeText(t); toast('اتنسخ ✓'); }
  catch (e) { const r = document.createRange(); r.selectNodeContents(box); const s = getSelection(); s.removeAllRanges(); s.addRange(r); toast('علّم على اللينك وانسخه'); }
}

// الضيف: الإشعارات والشكل بس
function renderGuestSettings() {
  const theme = (() => { try { return localStorage.getItem('theme') || 'auto'; } catch (e) { return 'auto'; } })();
  $('#settings').innerHTML = `
  <header class="top"><div class="brand"><button class="iconbtn" id="closeSettings" aria-label="رجوع">→</button><div><h1>⚙️ الإعدادات</h1></div></div></header>
  <main>
    <div class="group"><h2>الإشعارات</h2>
      <div class="item"><div class="lbl">الإشعارات على الموبايل ده<small>${pushState === 'on' ? '✓ شغالة، أول ما يظهر عرض يستاهل هيوصلك' : pushState === 'denied' ? 'مقفولة من إعدادات الموبايل' : pushState === 'unsupported-ios-browser' ? 'ضيف الأداة للشاشة الرئيسية الأول' : pushState === 'unsupported' ? 'المتصفح ده مبيدعمش الإشعارات' : 'مش متفعّلة'}</small></div>
        ${pushState === 'on' ? `<button class="btn small ghost" id="testPush">ابعت تجربة</button>` : (pushState === 'off' ? `<button class="btn small" id="pushBtn2">فعّل</button>` : '')}</div>
    </div>
    <div class="group"><h2>الشكل</h2>
      <div class="item"><div class="lbl">نهاري / ليلي</div>${seg('theme', [['auto', 'تلقائي'], ['light', 'نهاري'], ['dark', 'ليلي']], theme, false)}</div>
    </div>
    <p class="sub" style="text-align:center">بنتابع ${fmt(D.tracked || 0)} منتج في أمازون ونون وجوميا وبي تك وكارفور${D.lastRun ? ` · آخر لفّة ${ago(D.lastRun.at)}` : ''}</p>
  </main>`;
  bindSettings();
}

function renderSettings() {
  if (D.guest) return renderGuestSettings();
  const ro = false, st = D.sites;   // المفتاح المؤقت بيشوف نفس الشكل، والسيرفر هو اللي بيرفض الحفظ
  const theme = (() => { try { return localStorage.getItem('theme') || 'auto'; } catch (e) { return 'auto'; } })();
  const words = (key, title, hint) => `<div class="group"><h2>${title}</h2><div class="sub" style="padding:0 14px 6px">${hint}</div>
    <div class="words">${S[key].map((w, i) => `<span class="word">${esc(w)}${ro ? '' : `<button data-wdel="${key}:${i}" aria-label="شيل">×</button>`}</span>`).join('') || '<span class="sub">مفيش</span>'}</div>
    ${ro ? '' : `<div class="addword"><input type="text" id="add-${key}" placeholder="اكتب كلمة"><button class="btn small" data-wadd="${key}">ضيف</button></div>`}</div>`;
  $('#settings').innerHTML = `
  <header class="top"><div class="brand"><button class="iconbtn" id="closeSettings" aria-label="رجوع">→</button><div><h1>⚙️ الإعدادات</h1><div class="sub">أي تغيير بيتطبق من اللفّة اللي بعدها</div></div></div></header>
  <main>
    ${ro ? '<div class="notice info" style="margin:0 0 14px">👀 عرض بس (مفتاح مؤقت)</div>' : ''}
    ${shareGroup()}
    <div class="group"><h2>المواقع</h2>
      ${Object.keys(SITES).map(s => `<div class="item"><div class="lbl">${SITES[s]}<small>${!st[s] ? 'لسه متقراش' : st[s].ok ? `✓ اتقرى ${ago(st[s].at)} — ${st[s].items} منتج` : !siteDown(st[s]) ? `✓ اتقرى ${ago(st[s].lastOk)} — آخر لفّة رفض، هنجرّب اللفّة الجاية` : `مقفول: ${esc(st[s].reason || '')}`}</small></div>${sw('site:' + s, S.sites[s], ro)}</div>`).join('')}
    </div>
    ${alarmGroup()}
    <div class="group"><h2><span>الأقسام</span>${ro ? '' : `<span><button class="btn small ghost" id="allOn">شغّل الكل</button> <button class="btn small ghost" id="allOff">اقفل الكل</button></span>`}</h2>
      ${CATS.map(([c, n]) => `<div class="item"><div class="lbl">${n}
        <div class="range">من <input type="number" inputmode="numeric" min="0" data-r="${c}:min" value="${S.cats[c].min ?? ''}" placeholder="أي سعر" ${ro ? 'disabled' : ''}> لحد <input type="number" inputmode="numeric" min="0" data-r="${c}:max" value="${S.cats[c].max ?? ''}" placeholder="أي سعر" ${ro ? 'disabled' : ''}> ج</div></div>${sw('cat:' + c, S.cats[c].on, ro)}</div>`).join('')}
    </div>
    <div class="group"><h2>الحكم على العرض</h2>
      <div class="item"><div class="lbl">أقل خصم حقيقي<small>مقارنة بمتوسط سعره في آخر 30 يوم</small></div>${seg('minDisc', [[10, '10%'], [15, '15%'], [20, '20%'], [30, '30%']], S.minDisc, ro)}</div>
      <div class="item"><div class="lbl">أقل تقييم</div>${seg('minRating', [[3.5, '⭐3.5'], [4, '⭐4'], [4.5, '⭐4.5']], S.minRating, ro)}</div>
      <div class="item"><div class="lbl">بايع موثوق بس<small>أمازون نفسه، noon express، جوميا إكسبريس، بي تك وكارفور نفسهم</small></div>${sw('trustedOnly', S.trustedOnly, ro)}</div>
    </div>
    ${words('want', '🔎 دوّرلي على', 'كل لفّة بتدوّر على كلمة منهم في أمازون ونون')}
    ${words('ban', '🚫 طنّش أي حاجة فيها', 'أي منتج اسمه فيه كلمة من دول بيتطنّش')}
    <div class="group"><h2>الإشعارات</h2>
      <div class="item"><div class="lbl">الإشعارات على الموبايل ده<small>${pushState === 'on' ? '✓ شغالة' : pushState === 'denied' ? 'مقفولة من إعدادات الموبايل' : pushState === 'unsupported-ios-browser' ? 'ضيف الأداة للشاشة الرئيسية الأول' : pushState === 'unsupported' ? 'المتصفح ده مبيدعمش الإشعارات' : 'مش متفعّلة'}</small></div>
        ${ro ? '' : pushState === 'on' ? `<button class="btn small ghost" id="testPush">ابعت تجربة</button>` : (pushState === 'off' ? `<button class="btn small" id="pushBtn2">فعّل</button>` : '')}</div>
      <div class="item"><div class="lbl">اللقطات بس<small>لو مقفول هيوصلك كمان على العروض الكويسة</small></div>${sw('n:hotOnly', S.notify.hotOnly, ro)}</div>
      <div class="item"><div class="lbl">ساعات هدوء<small>من 12 بالليل لـ 8 الصبح: اللي يجي فيها يتجمع ويوصلك الصبح</small></div>${sw('n:quiet', S.notify.quiet, ro)}</div>
      <div class="item"><div class="lbl">المنتجات اللي بتابعها<small>إشعار أول ما المنتج يوصل للسعر اللي عاوزه</small></div>${sw('n:watch', S.notify.watch, ro)}</div>
    </div>
    <div class="group"><h2>الشكل</h2>
      <div class="item"><div class="lbl">نهاري / ليلي</div>${seg('theme', [['auto', 'تلقائي'], ['light', 'نهاري'], ['dark', 'ليلي']], theme, false)}</div>
    </div>
    <p class="sub" style="text-align:center">بنتابع ${fmt(D.tracked || 0)} منتج${D.lastRun ? ` · آخر لفّة ${ago(D.lastRun.at)} (${D.lastRun.jobs.map(j => esc(j.q)).join('، ')})` : ''}</p>
  </main>`;
  bindSettings();
}

let saveT;
function save() {
  clearTimeout(saveT);
  saveT = setTimeout(async () => {
    const r = await api('/api/settings', S);
    if (r.ok) { D.settings = r.settings; toast('اتحفظ ✓ هيتطبق من اللفّة الجاية'); } else toast(r.error || 'محصلش حفظ، جرّب تاني');
  }, 500);
}
function bindSettings() {
  const root = $('#settings');
  $('#closeSettings').onclick = () => history.back();
  root.querySelectorAll('input[data-k]').forEach(i => i.onchange = () => {
    const [a, b] = i.dataset.k.split(':');
    if (a === 'site') S.sites[b] = i.checked; else if (a === 'cat') S.cats[b].on = i.checked; else if (a === 'n') S.notify[b] = i.checked; else S[a] = i.checked;
    save();
  });
  root.querySelectorAll('input[data-r]').forEach(i => i.onchange = () => {
    const [c, f] = i.dataset.r.split(':'); const v = i.value.trim();
    S.cats[c][f] = v === '' ? null : Math.max(0, Math.round(+v)); save();
  });
  root.querySelectorAll('[data-seg]').forEach(g => g.querySelectorAll('button').forEach(b => b.onclick = () => {
    const id = g.dataset.seg, v = b.dataset.v;
    g.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
    if (id === 'theme') { try { if (v === 'auto') localStorage.removeItem('theme'); else localStorage.setItem('theme', v); } catch (e) {} if (v === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', v); return; }
    S[id] = +v; save();
  }));
  const all = on => { CATS.forEach(([c]) => S.cats[c].on = on); renderSettings(); save(); };
  if ($('#allOn')) { $('#allOn').onclick = () => all(true); $('#allOff').onclick = () => all(false); }
  root.querySelectorAll('[data-wdel]').forEach(b => b.onclick = () => { const [k, i] = b.dataset.wdel.split(':'); S[k].splice(+i, 1); renderSettings(); save(); });
  root.querySelectorAll('[data-wadd]').forEach(b => {
    const k = b.dataset.wadd, inp = $('#add-' + k);
    const add = () => { const w = inp.value.trim(); if (!w) return; if (!S[k].includes(w)) S[k].push(w); renderSettings(); save(); };
    b.onclick = add; inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); add(); } };
  });
  if ($('#pushBtn2')) $('#pushBtn2').onclick = enablePush;
  if ($('#ghSave')) $('#ghSave').onclick = async () => {
    const t = $('#ghTok').value.trim(); if (!t) return toast('الزق المفتاح الأول');
    $('#ghSave').disabled = true;
    const r = await api('/api/alarm', { token: t });
    $('#ghSave').disabled = false;
    if (!r.ok) return toast(r.error || 'محصلش حفظ، جرّب تاني', 4500);
    D.alarm = r.alarm; renderSettings(); $('#alarm')?.scrollIntoView({ block: 'center' });
    toast(r.first?.dispatched ? 'اتحفظ ✓ وبدأت لفّة دلوقتي. فاضل تحط اللينك في cron-job.org' : r.first?.msg ? '⚠ اتحفظ بس: ' + r.first.msg : 'اتحفظ ✓ فاضل تحط اللينك في cron-job.org', 5000);
  };
  if ($('#ghCopy')) $('#ghCopy').onclick = () => copyText(D.alarm.url, $('#alarm .codebox'));
  if ($('#shareCopy')) $('#shareCopy').onclick = () => copyText(D.share, $('#shareBox'));
  if ($('#shareSend')) $('#shareSend').onclick = async () => {
    // قايمة المشاركة بتاعة الموبايل (واتساب وغيره)، ولو مش موجودة واتساب على طول
    if (navigator.share) { try { await navigator.share({ title: 'رادار العروض', text: SHARE_TEXT, url: D.share }); } catch (e) {} return; }
    window.open('https://wa.me/?text=' + encodeURIComponent(SHARE_TEXT + '\n' + D.share), '_blank', 'noopener');
  };
  if ($('#ghDel')) $('#ghDel').onclick = async () => {
    if (!confirm('تشيل مفتاح GitHub؟ المنبّه هيقف واللفّة هتمشي على جدول GitHub بس')) return;
    const r = await api('/api/alarm/delete', {}); if (r.ok) { D.alarm = r.alarm; renderSettings(); toast('اتشال'); }
  };
  if ($('#testPush')) $('#testPush').onclick = async () => {
    let endpoint;   // الضيف بيجرّب على موبايله هو بس
    if (D.guest) try { endpoint = (await (await navigator.serviceWorker.ready).pushManager.getSubscription())?.endpoint; } catch (e) {}
    const r = await api('/api/test-push', endpoint ? { endpoint } : {}); toast(r.ok && r.sent ? 'اتبعت ✓ هيوصلك حالاً' : 'موصلش، جرّب تفعّل الإشعارات تاني'); };
}
function openSettings() { renderSettings(); $('#settings').hidden = false; document.body.style.overflow = 'hidden'; }
function closeSettings() { $('#settings').hidden = true; document.body.style.overflow = ''; render(); }

// ---------- الإشعارات ----------
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const u8 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - s.length % 4) % 4)), c => c.charCodeAt(0));
async function checkPush() {
  if (!('serviceWorker' in navigator)) { pushState = 'unsupported'; return; }
  if (!('PushManager' in window) || !('Notification' in window)) { pushState = isIOS && !standalone ? 'unsupported-ios-browser' : 'unsupported'; return; }
  if (Notification.permission === 'denied') { pushState = 'denied'; return; }
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  pushState = sub && Notification.permission === 'granted' ? 'on' : 'off';
}
async function enablePush() {
  try {
    if (!D.vapid) return toast('الإشعارات لسه مش متجهزة على السيرفر');
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') { pushState = perm === 'denied' ? 'denied' : 'off'; render(); return toast('لازم توافق على الإشعارات'); }
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: u8(D.vapid) });
    const r = await api('/api/subscribe', { sub: sub.toJSON() });
    if (!r.ok) return toast(r.error || 'حصلت مشكلة');
    pushState = 'on'; render(); if (!$('#settings').hidden) renderSettings();
    toast('تمام ✓ هيوصلك إشعار تجربة دلوقتي', 4000);
  } catch (e) { toast('حصلت مشكلة: ' + e.message, 4000); }
}

// ---------- تشغيل ----------
document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => { tab = b.dataset.tab; render(); window.scrollTo({ top: 0 }); });
$('#openSettings').onclick = () => { if (!D) return; history.pushState({ s: 1 }, '', '#settings'); openSettings(); };
window.addEventListener('popstate', () => { if (location.hash !== '#settings' && !$('#settings').hidden) closeSettings(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && K) load(); });
setInterval(() => { if (document.visibilityState === 'visible' && K && $('#settings').hidden) load(); }, 60000);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
(async () => {
  try { await Promise.race([checkPush(), new Promise(r => setTimeout(r, 3000))]); } catch (e) {}
  await load();
  if (location.hash === '#settings' && D) openSettings();
  else if (location.hash === '#watch') { tab = 'watch'; render(); }
})();
