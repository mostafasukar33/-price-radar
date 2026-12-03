// رادار العروض — الشاشات (من غير مكتبات)
const K = window.__K || '';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SITES = { amazon: 'أمازون', noon: 'نون' };
const HOSTS = /^(www\.)?(amazon\.eg|noon\.com)$/;
const fmt = n => Math.round(n).toLocaleString('en-US');
const safeUrl = u => { try { const x = new URL(u); return x.protocol === 'https:' && HOSTS.test(x.hostname) ? x.href : '#'; } catch (e) { return '#'; } };
const safeImg = u => { try { const x = new URL(u); return x.protocol === 'https:' ? x.href : ''; } catch (e) { return ''; } };
let D = null, S = null, tab = 'hot', pushState = 'unknown';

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
function render() {
  const lr = D.lastRun;
  $('#lastRun').textContent = lr ? `آخر لفّة ${ago(lr.at)}${lr.src === 'home' ? ' · من كمبيوتر البيت 🏠' : ''}` : 'أول لفّة لسه مجتش';
  $('#stats').innerHTML = `
    <div class="stat hot"><b>${D.stats.hot}</b><span>🔥 لقطات</span></div>
    <div class="stat good"><b>${D.stats.good}</b><span>✅ عروض كويسة</span></div>
    <div class="stat skip"><b>${D.stats.ign}</b><span>🚫 اتطنّش</span></div>`;
  renderNotices();
  document.querySelectorAll('.tabs button').forEach(b => {
    b.classList.toggle('on', b.dataset.tab === tab);
    const n = b.dataset.tab === 'watch' ? D.watch.length : D.stats[b.dataset.tab];
    b.innerHTML = { hot: '🔥 لقطات', good: '✅ كويسة', watch: '👁 بتابعها' }[b.dataset.tab] + (n ? ` <span class="n">${n}</span>` : '');
  });
  if (tab === 'watch') renderWatch(); else renderDeals(tab);
}

function siteChips() {
  return Object.keys(SITES).map(s => {
    const st = D.sites[s];
    if (!D.settings.sites[s]) return `<span class="chip dis">${SITES[s]}</span>`;
    if (!st) return `<span class="chip">${SITES[s]}: لسه</span>`;
    return st.ok ? `<span class="chip ok">${SITES[s]} ✓ ${st.items} منتج</span>` : `<span class="chip off">${SITES[s]}: مقفول</span>`;
  }).join('');
}

function renderNotices() {
  const out = [];
  const blocked = Object.keys(SITES).filter(s => D.settings.sites[s] && D.sites[s] && !D.sites[s].ok);
  if (blocked.length) {
    out.push(`<div class="notice"><b>⚠ ${blocked.map(s => SITES[s]).join(' و')} ${blocked.length > 1 ? 'مقفولين' : 'مقفول'} في آخر لفّة</b> — الموقع منع القراية، فبنكمّل بالباقي ونجرّب تاني اللفّة الجاية.
      ${blocked.map(s => `<div class="sub">${SITES[s]}: ${esc(D.sites[s].reason || '')}${D.sites[s].lastOk ? ` (آخر مرة اتقرى ${ago(D.sites[s].lastOk)})` : ''}</div>`).join('')}
      <div class="sites">${siteChips()}</div></div>`);
  } else if (D.lastRun) {
    out.push(`<div class="sites" style="margin-top:10px">${siteChips()}</div>`);
  }
  if (!D.readOnly && pushState !== 'on' && pushState !== 'unsupported-ios-browser' && pushState !== 'unknown') {
    if (pushState === 'denied') out.push(`<div class="notice info">🔕 الإشعارات مقفولة من الموبايل. افتحها من إعدادات الموبايل ← الإشعارات ← رادار العروض.</div>`);
    else out.push(`<div class="notice info">🔔 فعّل الإشعارات علشان يوصلك العرض أول ما يظهر.<button class="btn" id="pushBtn">فعّل الإشعارات</button></div>`);
  }
  if (pushState === 'unsupported-ios-browser') out.push(`<div class="notice info">📲 علشان الإشعارات على الآيفون: اضغط زرار المشاركة <b>⎋</b> ← <b>إضافة للشاشة الرئيسية</b>، وبعدين افتح رادار العروض من الأيقونة.</div>`);
  $('#notices').innerHTML = out.join('');
  const pb = $('#pushBtn'); if (pb) pb.onclick = enablePush;
}

function card(it) {
  const img = safeImg(it.image), off = it.was ? Math.round((it.was - it.price) / it.was * 100) : 0;
  const why = (it.why || []).map(w => `<li class="${w.startsWith('⚠') ? 'w' : w.startsWith('📊') ? 'c' : ''}">${esc(w)}</li>`).join('');
  return `<article class="card">
    <div class="media">${img ? `<img src="${esc(img)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}
      <span class="badge-site">${SITES[it.site]}</span>
      <span class="verdict ${it.v}">${it.v === 'hot' ? '🔥 لقطة — تستاهل' : '✅ عرض كويس'}</span></div>
    <div class="body">
      <h3 class="title">${esc(it.title)}</h3>
      <div class="price"><b>${fmt(it.price)} ج</b>${it.was ? `<s>${fmt(it.was)} ج</s><span class="off" dir="ltr">-${off}%</span>` : ''}</div>
      ${why ? `<ul class="why">${why}</ul>` : ''}
      <a class="btn" href="${esc(safeUrl(it.url))}" target="_blank" rel="noopener noreferrer">افتح في ${SITES[it.site]} ←</a>
    </div></article>`;
}

function renderDeals(v) {
  const L = D.items.filter(it => it.v === v).sort((a, b) => (b.real ?? b.shown ?? 0) - (a.real ?? a.shown ?? 0));
  const ign = D.items.filter(it => it.v === 'ign').sort((a, b) => b.at - a.at);
  let h = '';
  if (L.length) h = L.map(card).join('');
  else {
    const collecting = D.tracked ? `<p>بنجمع أسعار <b>${fmt(D.tracked)}</b> منتج دلوقتي. اللقطة لازم يبقى ليها تاريخ أسعار (3 أيام على الأقل) أو نفس الموديل أرخص في موقع تاني، فالعروض بتبدأ تظهر بعد كام يوم.</p>` : '<p>أول ما اللفّة تجيب أسعار هتظهر هنا.</p>';
    h = `<div class="empty"><div class="big">${v === 'hot' ? '🔥' : '✅'}</div><p><b>${v === 'hot' ? 'مفيش لقطات دلوقتي' : 'مفيش عروض كويسة دلوقتي'}</b></p>${collecting}</div>`;
  }
  if (ign.length) {
    h += `<details class="ignored"><summary>🚫 ${ign.length} عرض اتطنّش — شوف ليه</summary>${ign.map(it => `
      <div class="ign">${safeImg(it.image) ? `<img src="${esc(safeImg(it.image))}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}
        <div style="min-width:0"><div class="t">${esc(it.title)}</div>
        <div class="m">${SITES[it.site]} · ${fmt(it.price)} ج${it.was ? ` (مكتوب بدل ${fmt(it.was)})` : ''}</div>
        <div class="r">${esc(it.reason)}</div></div></div>`).join('')}</details>`;
  }
  $('#view').innerHTML = h;
}

// ---------- بتابعها ----------
function renderWatch() {
  const ro = '';
  let h = `<form class="form" id="wform">
    <h3>👁 تابع منتج</h3>
    <label class="field"><span>لينك المنتج (أمازون / نون)</span><input type="url" id="wurl" placeholder="ألزق اللينك هنا" required ${ro}></label>
    <label class="field"><span>السعر اللي عاوزه (جنيه)</span><input type="number" id="wtarget" inputmode="numeric" min="1" placeholder="مثلاً 12000" required ${ro}></label>
    <button class="btn" ${ro}>تابع وابعتلي إشعار أول ما يوصله</button>
    <div class="err" id="werr"></div></form>`;
  if (!D.watch.length) h += `<div class="empty"><div class="big">👁</div><p>لسه مش بتتابع حاجة. ألزق لينك أي منتج وحط السعر اللي عاوزه.</p></div>`;
  for (const w of D.watch) {
    const reached = w.price != null && w.price <= w.target;
    const img = safeImg(w.image);
    h += `<div class="wcard">${img ? `<img src="${esc(img)}" alt="" referrerpolicy="no-referrer">` : `<img alt="" src="/icon-192.png">`}
      <div class="info"><div class="t">${esc(w.title || 'لسه بنقرا المنتج… (هيظهر بعد اللفّة الجاية)')}</div>
      <div class="p">${w.price != null ? `دلوقتي <b>${fmt(w.price)} ج</b>` : 'السعر: لسه'} · عاوزه بـ <b>${fmt(w.target)} ج</b></div>
      <div class="p ${reached ? 'reached' : 'left'}">${w.price == null ? '' : reached ? '✓ وصل للسعر اللي عاوزه' : `باقي ${fmt(w.price - w.target)} ج`}${w.low && w.price != null && w.low < w.price ? ` · أقل سعر شفناه ${fmt(w.low)} ج` : ''}</div>
      ${w.err ? `<div class="p" style="color:var(--bad)">آخر محاولة: ${esc(w.err)}</div>` : w.checked ? `<div class="p left">اتشيّك ${ago(w.checked)}</div>` : ''}
      <div class="row"><a class="btn small ghost" href="${esc(safeUrl(w.url))}" target="_blank" rel="noopener noreferrer">افتح في ${SITES[w.site]} ←</a>${D.readOnly ? '' : `<button class="link" data-del="${esc(w.id)}">شيل</button>`}</div></div></div>`;
  }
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

function renderSettings() {
  const ro = false, st = D.sites;   // المفتاح المؤقت بيشوف نفس الشكل، والسيرفر هو اللي بيرفض الحفظ
  const theme = (() => { try { return localStorage.getItem('theme') || 'auto'; } catch (e) { return 'auto'; } })();
  const words = (key, title, hint) => `<div class="group"><h2>${title}</h2><div class="sub" style="padding:0 14px 6px">${hint}</div>
    <div class="words">${S[key].map((w, i) => `<span class="word">${esc(w)}${ro ? '' : `<button data-wdel="${key}:${i}" aria-label="شيل">×</button>`}</span>`).join('') || '<span class="sub">مفيش</span>'}</div>
    ${ro ? '' : `<div class="addword"><input type="text" id="add-${key}" placeholder="اكتب كلمة"><button class="btn small" data-wadd="${key}">ضيف</button></div>`}</div>`;
  $('#settings').innerHTML = `
  <header class="top"><div class="brand"><button class="iconbtn" id="closeSettings" aria-label="رجوع">→</button><div><h1>⚙️ الإعدادات</h1><div class="sub">أي تغيير بيتطبق من اللفّة اللي بعدها</div></div></div></header>
  <main>
    ${ro ? '<div class="notice info" style="margin:0 0 14px">👀 عرض بس (مفتاح مؤقت)</div>' : ''}
    <div class="group"><h2>المواقع</h2>
      ${Object.keys(SITES).map(s => `<div class="item"><div class="lbl">${SITES[s]}<small>${!st[s] ? 'لسه متقراش' : st[s].ok ? `✓ اتقرى ${ago(st[s].at)} — ${st[s].items} منتج` : `مقفول: ${esc(st[s].reason || '')}`}</small></div>${sw('site:' + s, S.sites[s], ro)}</div>`).join('')}
    </div>
    ${alarmGroup()}
    <div class="group"><h2><span>الأقسام</span>${ro ? '' : `<span><button class="btn small ghost" id="allOn">شغّل الكل</button> <button class="btn small ghost" id="allOff">اقفل الكل</button></span>`}</h2>
      ${CATS.map(([c, n]) => `<div class="item"><div class="lbl">${n}
        <div class="range">من <input type="number" inputmode="numeric" min="0" data-r="${c}:min" value="${S.cats[c].min ?? ''}" placeholder="أي سعر" ${ro ? 'disabled' : ''}> لحد <input type="number" inputmode="numeric" min="0" data-r="${c}:max" value="${S.cats[c].max ?? ''}" placeholder="أي سعر" ${ro ? 'disabled' : ''}> ج</div></div>${sw('cat:' + c, S.cats[c].on, ro)}</div>`).join('')}
    </div>
    <div class="group"><h2>الحكم على العرض</h2>
      <div class="item"><div class="lbl">أقل خصم حقيقي<small>مقارنة بمتوسط سعره في آخر 30 يوم</small></div>${seg('minDisc', [[10, '10%'], [15, '15%'], [20, '20%'], [30, '30%']], S.minDisc, ro)}</div>
      <div class="item"><div class="lbl">أقل تقييم</div>${seg('minRating', [[3.5, '⭐3.5'], [4, '⭐4'], [4.5, '⭐4.5']], S.minRating, ro)}</div>
      <div class="item"><div class="lbl">بايع موثوق بس<small>أمازون نفسه، noon express</small></div>${sw('trustedOnly', S.trustedOnly, ro)}</div>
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
  if ($('#ghCopy')) $('#ghCopy').onclick = async () => {
    try { await navigator.clipboard.writeText(D.alarm.url); toast('اتنسخ ✓'); }
    catch (e) { const r = document.createRange(); r.selectNodeContents($('.codebox')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); toast('علّم على اللينك وانسخه'); }
  };
  if ($('#ghDel')) $('#ghDel').onclick = async () => {
    if (!confirm('تشيل مفتاح GitHub؟ المنبّه هيقف واللفّة هتمشي على جدول GitHub بس')) return;
    const r = await api('/api/alarm/delete', {}); if (r.ok) { D.alarm = r.alarm; renderSettings(); toast('اتشال'); }
  };
  if ($('#testPush')) $('#testPush').onclick = async () => { const r = await api('/api/test-push', {}); toast(r.ok && r.sent ? 'اتبعت ✓ هيوصلك حالاً' : 'موصلش، جرّب تفعّل الإشعارات تاني'); };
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
  else if (location.hash === '#good' || location.hash === '#watch') { tab = location.hash.slice(1); render(); }
})();
