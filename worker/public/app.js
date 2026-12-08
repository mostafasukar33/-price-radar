// رادار العروض — الشاشات (من غير مكتبات)
const K = window.__K || '';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SITES = { amazon: 'أمازون', noon: 'نون', jumia: 'جوميا', btech: 'بي تك', carrefour: 'كارفور', raya: 'راية', twob: '2B', dream: 'دريم 2000' };
const HOSTS = /^(www\.)?(amazon\.eg|noon\.com|jumia\.com\.eg|btech\.com|carrefouregypt\.com|rayashop\.com|2b\.com\.eg|dream2000\.com)$/;
const HOME_ONLY = ['jumia', 'twob'];   // بيتقروا من كمبيوتر البيت بس
const ALL_SITES = 'أمازون ونون وجوميا وبي تك وكارفور وراية و2B ودريم 2000';
const ALL_SITES_H = ALL_SITES.replace('2B', '<bdi>2B</bdi>');   // «2B» جوه كلام عربي بيتلخبط من غير bdi
const fmt = n => Math.round(n).toLocaleString('en-US');
const safeUrl = u => { try { const x = new URL(u); return x.protocol === 'https:' && HOSTS.test(x.hostname) ? x.href : '#'; } catch (e) { return '#'; } };
const safeImg = u => { try { const x = new URL(u); return x.protocol === 'https:' ? x.href : ''; } catch (e) { return ''; } };
let D = null, S = null, tab = 'deals', pushState = 'unknown';
// الموقع المختار في العروض (الكل أو موقع واحد)، والأداة بتفتكره
let siteSel = (() => { try { return localStorage.getItem('site') || 'all'; } catch (e) { return 'all'; } })();
// الترتيب (الأحسن بالدرجة / أكبر خصم / الأرخص)، والأداة بتفتكره
let sortBy = (() => { try { return localStorage.getItem('sort') || 'score'; } catch (e) { return 'score'; } })();
// الضيف مبيغيّرش حاجة في السيرفر: اللي بيطنّشه بيتحفظ على موبايله بس
const localHid = (() => { try { return JSON.parse(localStorage.getItem('hid') || '{}'); } catch (e) { return {}; } })();
const saveLocalHid = () => { try { localStorage.setItem('hid', JSON.stringify(localHid)); } catch (e) {} };
const UNIT_AR = { kg: 'الكيلو', l: 'اللتر', pc: 'الحتة' };
const CAT_AR = { phones: 'الموبايلات', laptops: 'اللابتوبات', audio: 'السماعات والساعات', kitchen: 'أجهزة المطبخ', grocery: 'السوبر ماركت', appliances: 'الأجهزة الكبيرة', tv: 'التلفزيونات', beauty: 'العناية والتجميل', fashion: 'الملابس', gaming: 'الألعاب', home: 'البيت', kids: 'الأطفال', sports: 'الرياضة', want: 'كلماتك' };
const NEWS_V = 3;   // لما يزيد: كارت «الجديد» بيظهر مرة لكل موبايل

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
// رخيص / عادي / غالي: شريط زي جوجل (الرخيص يمين والغالي شمال) وجملة تقولك تشتري ولا تستنى
const LV = { low: ['👍', 'رخيص — وقت كويس تشتري'], mid: ['🙂', 'سعره عادي'], high: ['✋', 'غالي دلوقتي — استنى'] };
const lvPill = lv => lv && LV[lv.lv] ? `<span class="lvp ${lv.lv}">${LV[lv.lv][0]} ${lv.lv === 'low' ? 'رخيص' : lv.lv === 'high' ? 'غالي' : 'عادي'}</span>` : '';
function levelBox(lv, price) {
  if (!lv || !LV[lv.lv]) return '';
  const span = Math.max(1, lv.hi - lv.lo), at = x => Math.max(0, Math.min(100, (x - lv.lo) / span * 100));
  const band = lv.avg ? [at(lv.avg * 0.95), at(lv.avg * 1.05)] : null, c = lv.avg ? at(lv.avg) : -1;
  // «العادي» تحت مكانه على الشريط؛ ولو جنب طرف يتكتب مع رقم الطرف ده
  const end = (x, near) => `<span>${near ? 'العادي ≈ ' : ''}${fmt(x)} ج</span>`;
  return `<div class="level ${lv.lv}"><div class="lt">${LV[lv.lv][0]} <b>${LV[lv.lv][1]}</b></div><div class="lw">${esc(lv.why)}</div>
    ${lv.hi > lv.lo ? `<div class="lbar">${band ? `<span class="band" style="right:${band[0].toFixed(1)}%;width:${Math.max(3, band[1] - band[0]).toFixed(1)}%"></span>` : ''}<i style="right:clamp(-2px, calc(${at(price).toFixed(1)}% - 9px), calc(100% - 16px))"></i></div>
    <div class="lends">${end(lv.lo, c >= 0 && c < 22)}${c >= 22 && c <= 78 ? `<span class="mid" style="right:${c.toFixed(1)}%">العادي ${fmt(lv.avg)}</span>` : ''}${end(lv.hi, c > 78)}</div>` : ''}</div>`;
}
const primeTag = '<span class="prime">Prime</span>';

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
  if (D.guest) D.items = D.items.map(it => localHid[it.pid] && it.v !== 'ign' ? { ...it, v: 'ign', reason: 'انت طنّشته', hid: 1 } : it);
  render();
  // جاي من إشعار (#item=pid أو #watch=pid): الصفحة الرئيسية تحت، وصفحة المنتج فوقها علشان «رجوع» يرجّع للأداة
  if (/^#(item|watch)=/.test(location.hash)) { const h = location.hash; history.replaceState(null, '', location.pathname + location.search); goTo(h); }
  if (location.hash.startsWith('#search') && D.searches && $('#searchSheet').hidden) openSearch(decodeURIComponent(location.hash.slice(8)), true);
  else if (!$('#searchSheet').hidden) renderSearch();
}

// يفتح صفحة منتج من إشعار: #item=pid (عرض) أو #watch[=pid] (حاجة بتتابعها)
function goTo(h) {
  const m = /^#(item|watch)(?:=(.+))?$/.exec(h || '');
  if (!m || !D) return;
  const pid = m[2] ? decodeURIComponent(m[2]) : '';
  if (m[1] === 'watch') { tab = 'watch'; render(); window.scrollTo({ top: 0 }); }
  if (pid && D.items.some(x => x.pid === pid)) {
    openItem(pid);
  } else if (m[1] === 'item') toast('العرض ده مبقاش في القايمة، شوف العروض الجديدة', 3500);
}
if ('serviceWorker' in navigator) navigator.serviceWorker.onmessage = async e => {
  const h = e.data && e.data.go; if (!h) return;
  if (!$('#settings').hidden) closeSettings();
  if (!$('#searchSheet').hidden) closeSearch();
  if (!$('#itemSheet').hidden) closeItem();
  history.replaceState(null, '', location.pathname + location.search);
  await load(); goTo(h);
};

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
  if (newsSeen() < NEWS_V) out.push(`<div class="news"><button class="x" id="newsX" aria-label="اقفل">×</button><b>🆕 الجديد في الأداة</b>
    <ul><li><b>3 محلات جديدة</b>: راية و<bdi>2B</bdi> ودريم 2000 (يعني 8 مواقع)</li><li>نفس المنتج بيتقارن في كل المواقع، وبيبان مين بيبيعه (المحل نفسه ولا محل تاني)</li>
    ${D.guest ? '' : '<li>🔎 <b>دوّر على حاجة</b> بقت مقارنة: <b>⭐ أحسن اختيار</b> و<b>💰 الأرخص</b> و<b>🛡️ الأضمن</b>، ونفس المنتج من كذا محل جنب بعض، وكل واحد جنبه زرار <b>🛒 اطلب</b></li><li>«📤 ابعت المقارنة» على واتساب بالأسعار واللينكات</li>'}</ul></div>`);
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
  const nx = $('#newsX'); if (nx) nx.onclick = () => { try { localStorage.setItem('news', String(NEWS_V)); } catch (e) {} renderNotices(); };
  bindInstall();
}
const newsSeen = () => { try { return +(localStorage.getItem('news') || 0); } catch (e) { return NEWS_V; } };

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
  const reasons = why.filter(w => w.startsWith('✔') && !w.includes('بايع موثوق') && !w.startsWith('✔ Prime')).map(shortWhy).slice(0, 2);
  // السعر المشطوب بيظهر بس لو خصم الموقع حقيقي. لو مبالغ فيه بنشيله ونكتب الخصم الحقيقي (مقارنة بمتوسط سعره)
  const real = it.real != null && !it.collecting ? Math.round(it.real * 100) : 0;
  const shown = it.was && !warn ? Math.round((it.was - it.price) / it.was * 100) : 0;
  const off = shown || real;
  const meta = [esc(SITES[it.site]), it.rating ? `⭐ ${it.rating}` : '', it.pr ? primeTag : trusted ? '✓ بايع موثوق' : '', it.collecting ? 'جديد علينا' : ''].filter(Boolean).join(' · ');
  const sc = it.sc ?? it.score;
  return `<div class="deal ${it.v}" data-pid="${esc(it.pid)}" role="button" tabindex="0">
    ${thumb(it.image, it.cat)}
    ${sc ? `<span class="score ${sc >= 8 ? 'hi' : sc >= 6 ? 'mid' : ''}" title="الدرجة من 10">${sc}</span>` : ''}
    <div class="info">
      <div class="t">${esc(it.title)}</div>
      <div class="pr"><b>${fmt(it.price)} ج</b>${shown ? `<s>${fmt(it.was)}</s>` : ''}${off >= 1 ? `<span class="off">-${off}%</span>` : ''}</div>
      ${reasons.map(r => `<div class="why">${esc(r)}</div>`).join('')}
      ${warn ? `<div class="why w">${esc(shortWhy(warn))}</div>` : ''}
      ${it.unit ? `<div class="unit">${UNIT_AR[it.unit.k]} بـ ${it.unit.k === 'pc' ? it.unit.up.toFixed(2) : fmt(it.unit.up)} ج</div>` : ''}
      <div class="meta">${meta}</div>
    </div></div>`;
}

function renderDeals() {
  const disc = x => x.real ?? x.shown ?? 0;
  const rank = sortBy === 'price' ? (a, b) => a.price - b.price : sortBy === 'disc' ? (a, b) => disc(b) - disc(a) : (a, b) => (b.sc ?? 0) - (a.sc ?? 0) || disc(b) - disc(a);
  // صف المواقع: الكل + كل موقع شغال وجنبه عدد عروضه. الموقع المختار بيعرض عروضه هو بس
  const on = Object.keys(SITES).filter(s => D.settings.sites[s]);
  if (siteSel !== 'all' && !on.includes(siteSel)) siteSel = 'all';
  const deals = s => D.items.filter(it => it.v !== 'ign' && (s === 'all' || it.site === s)).length;
  const chip = (s, label) => `<button class="${siteSel === s ? 'on' : ''}${s !== 'all' && !deals(s) ? ' zero' : ''}" data-site="${s}">${label}<span class="n">${deals(s)}</span></button>`;
  const bar = on.length > 1 ? `<div class="sites" role="tablist">${chip('all', 'الكل')}${on.map(s => chip(s, SITES[s])).join('')}</div>` : '';
  const items = D.items.filter(it => siteSel === 'all' || it.site === siteSel);
  // 🔎 دوّر على حاجة + 💰 وفّرت كام (لصاحب الأداة)
  const B = D.bought;
  const top = (D.searches ? `<button class="searchbar" id="openSearch"><span>🔎</span> دوّر على حاجة ناوي تشتريها…${D.searches.some(x => x.st === 'wait') ? '<em>بندوّر…</em>' : ''}</button>` : '')
    + (B && B.n ? `<button class="saved" id="savedBtn">💰 وفّرت <b>${fmt(B.total)} ج</b> من ${B.n} ${B.n === 1 ? 'حاجة' : B.n <= 10 ? 'حاجات' : 'حاجة'} اشتريتها${B.week ? ` · الأسبوع ده ${fmt(B.week)} ج` : ''}</button>` : '');
  const hot = items.filter(it => it.v === 'hot').sort(rank), good = items.filter(it => it.v === 'good').sort(rank);
  const ignAll = items.filter(it => it.v === 'ign').sort((a, b) => b.at - a.at), ign = ignAll.slice(0, 60);
  let h = '';
  if (hot.length + good.length > 1) h += `<div class="sortbar"><span>رتّب:</span>${[['score', '⭐ الأحسن'], ['disc', '💸 أكبر خصم'], ['price', '🔻 الأرخص']].map(([k, l]) => `<button class="${sortBy === k ? 'on' : ''}" data-sort="${k}">${l}</button>`).join('')}</div>`;
  if (hot.length) h += `<h2 class="sec">🔥 لقطات — تستاهل</h2>` + hot.map(card).join('');
  if (good.length) h += `<h2 class="sec">✅ عروض كويسة</h2>` + good.map(card).join('');
  if (!hot.length && !good.length) {
    h = siteSel !== 'all' ? `<div class="empty"><div class="big">🔍</div><p><b>مفيش عروض من ${SITES[siteSel]} دلوقتي</b></p>
      <p>${D.sites[siteSel]?.lastOk ? `آخر مرة اتقرى ${ago(D.sites[siteSel].lastOk)}. أول ما حاجة فيه تنزل بجد هتظهر هنا.` : 'لسه بنجمع أسعاره. العروض بتبدأ تظهر بعد كام يوم من أول قراية.'}</p></div>`
      : `<div class="empty"><div class="big">🔍</div><p><b>مفيش عروض تستاهل دلوقتي</b></p>
      <p>${D.tracked ? `بنراقب أسعار <b>${fmt(D.tracked)}</b> منتج. أول ما حاجة تنزل بجد هتظهر هنا.` : 'أول ما اللفّة تجيب أسعار هتظهر هنا.'}</p></div>`;
  }
  // 🛒 أرخص كيلو/لتر/حتة لكل حاجة دوّرنا عليها في السوبر ماركت
  const U = (D.units || []).map(g => ({ ...g, list: g.list.filter(x => siteSel === 'all' || x.site === siteSel) })).filter(g => g.list.length);
  if (U.length) h += `<details class="ignored units"><summary>🛒 الأرخص بالكيلو واللتر في السوبر ماركت</summary>${U.map(g => `
    <div class="ugroup"><div class="uq">«${esc(g.q)}» <span class="sub">· ${UNIT_AR[g.k]} · من ${g.n} منتج</span></div>${g.list.map((x, i) => `
      <a class="ign" href="${esc(safeUrl(x.url))}" target="_blank" rel="noopener noreferrer">${thumb(x.image, 'grocery')}
        <div class="info"><div class="t">${i === 0 ? '🥇 ' : ''}${esc(x.title)}</div>
        <div class="m"><b>${UNIT_AR[g.k]} بـ ${g.k === 'pc' ? x.up.toFixed(2) : fmt(x.up)} ج</b> · ${fmt(x.price)} ج · ${SITES[x.site]}</div></div></a>`).join('')}</div>`).join('')}</details>`;
  if (ign.length) {
    const n = ignAll.length;
    h += `<details class="ignored"><summary>🚫 ${n} ${n === 1 ? 'عرض اتطنّش' : n <= 10 ? 'عروض اتطنّشت' : 'عرض اتطنّشوا'} — شوف ليه</summary>${ign.map(it => `
      <div class="ign" data-pid="${esc(it.pid)}" role="button" tabindex="0">${thumb(it.image, it.cat)}
        <div class="info"><div class="t">${esc(it.title)}</div>
        <div class="m">${fmt(it.price)} ج${it.was ? ` <s>${fmt(it.was)}</s>` : ''} · ${SITES[it.site]}</div>
        <div class="r">${esc(it.reason)}</div></div></div>`).join('')}${n > ign.length ? `<div class="ign more">ودول آخر ${ign.length} بس</div>` : ''}</details>`;
  }
  // 🏆 أحسن عروض الأسبوع
  const WK = (D.week || []).filter(t => siteSel === 'all' || t.s === siteSel);
  if (WK.length) h += `<details class="ignored week"><summary>🏆 أحسن عروض الأسبوع</summary>${WK.map(t => `
    <a class="ign" href="${esc(safeUrl(t.u))}" target="_blank" rel="noopener noreferrer">${thumb(t.i, t.c)}
      <div class="info"><div class="t">${esc(t.t)}</div><div class="m"><b>${fmt(t.p)} ج</b> · ${SITES[t.s]}${t.pr ? ' · ' + primeTag : ''} · ${t.sc}/10</div></div></a>`).join('')}</details>`;
  $('#view').innerHTML = top + bar + h;
  if ($('#openSearch')) $('#openSearch').onclick = () => openSearch();
  if ($('#savedBtn')) $('#savedBtn').onclick = () => { history.pushState({ s: 1 }, '', '#settings'); openSettings(); setTimeout(() => $('#boughtG')?.scrollIntoView({ block: 'start' }), 50); };
  document.querySelectorAll('.sites [data-site]').forEach(b => b.onclick = () => {
    siteSel = b.dataset.site; try { localStorage.setItem('site', siteSel); } catch (e) {}
    renderDeals(); window.scrollTo({ top: 0 });
  });
  document.querySelectorAll('.sortbar [data-sort]').forEach(b => b.onclick = () => { sortBy = b.dataset.sort; try { localStorage.setItem('sort', sortBy); } catch (e) {} renderDeals(); });
  document.querySelectorAll('#view [data-pid]').forEach(el => { el.onclick = () => openItem(el.dataset.pid); el.onkeydown = e => { if (e.key === 'Enter') openItem(el.dataset.pid); }; });
}

// ---------- صفحة المنتج: الرسمة والأسعار في المواقع التانية ----------
// رسمة أقل سعر في كل يوم (آخر 30 يوم): خطوط أسعار على اليمين، وتاريخ تحت الأيام، وخط متقطع للمتوسط.
// لمس أي حتة في الرسمة بيكتب سعر اليوم ده فوقها. الزمن من الشمال لليمين زي أي رسمة
const dayDate = (d, o) => new Date(d * 864e5).toLocaleDateString('ar-EG-u-nu-latn', { timeZone: 'UTC', ...o });
const dayName = (d, today) => d === today ? 'النهارده' : d === today - 1 ? 'امبارح' : dayDate(d, { weekday: 'long', day: 'numeric', month: 'long' });
const niceStep = r => { const p = 10 ** Math.floor(Math.log10(r)), m = r / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p; };
let chartPts = [];   // مكان كل يوم في الرسمة (للّمس)
function chart(h, today, S) {
  if (!h || !h.length) return `<div class="nochart">📊 لسه بنجمع سعره. الرسمة بتظهر من تاني يوم.</div>`;
  if (h.length === 1) return `<div class="nochart">📊 شفناه ${h[0][0] === today ? 'النهارده' : dayName(h[0][0], today)} بس، فالرسمة هتبدأ تظهر من بكره.</div>`;
  const W = 360, H = 230, L = 10, R = 54, T = 14, B = 40;
  const last = h[h.length - 1], d1 = Math.max(today, last[0]), d0 = Math.min(h[0][0], d1 - 1);
  const ps = h.map(x => x[1]), avg = S && S.n >= 2 ? S.avg : null;
  let lo = Math.min(...ps, avg ?? Infinity), hi = Math.max(...ps, avg ?? -Infinity);
  // السعر ثابت أو الفرق صغير: نوسّع علشان الخط ميلزقش في الحرف
  if (hi - lo < hi * 0.08) { const m = (hi + lo) / 2; lo = m * 0.94; hi = m * 1.06; }
  const step = niceStep((hi - lo) / 3);
  lo = Math.floor((lo - (hi - lo) * 0.08) / step) * step; hi = Math.ceil((hi + (hi - lo) * 0.05) / step) * step;
  const x = d => L + (d - d0) / (d1 - d0) * (W - L - R), y = p => T + (hi - p) / (hi - lo) * (H - T - B);
  const base = H - B;
  let grid = '';
  for (let v = lo; v <= hi + 1e-6; v += step) grid += `<line x1="${L}" x2="${W - R + 4}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" class="grid"/><text x="${W - R + 8}" y="${(y(v) + 4).toFixed(1)}" class="lbl">${fmt(v)}</text>`;
  // تواريخ تحت: كل يوم لو الأيام قليلة، وإلا 4 تواريخ متوزعة
  const span = d1 - d0, ticks = span <= 6 ? Array.from({ length: span + 1 }, (_, i) => d0 + i) : [0, 1, 2, 3].map(i => Math.round(d0 + span * i / 3));
  const tick = d => d === today ? 'النهارده' : d === today - 1 && span <= 6 ? 'امبارح' : span <= 6 ? dayDate(d, { weekday: 'short' }) : dayDate(d, { day: 'numeric', month: 'short' });
  const xl = ticks.map((d, i) => `<text x="${x(d).toFixed(1)}" y="${H - 18}" class="lbl" text-anchor="${i === 0 ? 'start' : i === ticks.length - 1 ? 'end' : 'middle'}">${tick(d)}</text>${span <= 6 ? `<text x="${x(d).toFixed(1)}" y="${H - 4}" class="lbl dim" text-anchor="${i === 0 ? 'start' : i === ticks.length - 1 ? 'end' : 'middle'}">${span <= 3 ? dayDate(d, { day: 'numeric', month: 'short' }) : dayDate(d, { day: 'numeric', month: 'numeric' })}</text>` : ''}`).join('');
  // الخط: السعر بيفضل زي ما هو لحد ما يتغيّر، ولحد النهارده
  const pts = chartPts = h.map(([d, p]) => [x(d), y(p)]);
  let path = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) path += `H${pts[i][0].toFixed(1)}V${pts[i][1].toFixed(1)}`;
  const xe = x(d1); if (xe > pts[pts.length - 1][0]) path += `H${xe.toFixed(1)}`;
  const minI = ps.lastIndexOf(Math.min(...ps)), lx = xe, ly = y(last[1]);
  const showMin = minI !== h.length - 1 && Math.min(...ps) < last[1] && Math.abs(pts[minI][0] - lx) > 50;
  return `<div class="readout" id="readout"></div>
  <svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="رسمة سعره من ${span} يوم">
    ${grid}${xl}
    <path d="${path}V${base}H${pts[0][0].toFixed(1)}Z" class="area"/>
    ${avg ? `<line x1="${L}" x2="${W - R}" y1="${y(avg).toFixed(1)}" y2="${y(avg).toFixed(1)}" class="avg"/><text x="${L + 2}" y="${(y(avg) - 5).toFixed(1)}" class="lbl avgl">متوسط الشهر ${fmt(avg)}</text>` : ''}
    <path d="${path}" class="line"/>
    ${h.length <= 31 ? pts.map(([px, py], i) => i === h.length - 1 ? '' : `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="3" class="dot sm"/>`).join('') : ''}
    ${showMin ? `<circle cx="${pts[minI][0].toFixed(1)}" cy="${pts[minI][1].toFixed(1)}" r="4.5" class="dot lo"/><text x="${pts[minI][0].toFixed(1)}" y="${(pts[minI][1] + 18).toFixed(1)}" class="lbl lo" text-anchor="middle">أقل ${fmt(ps[minI])}</text>` : ''}
    <circle cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="6" class="dot"/>
    <line id="cur" x1="0" x2="0" y1="${T}" y2="${base}" class="cursor" visibility="hidden"/><circle id="curDot" r="5.5" class="dot hl" visibility="hidden"/>
    <rect x="0" y="0" width="${W}" height="${H}" fill="transparent" id="touch"/>
  </svg>`;
}
// ملخص بكلام: السعر عمل إيه
function trend(h, today) {
  const ps = h.map(x => x[1]), now = ps[ps.length - 1], days = today - h[0][0] + 1;
  const hiI = ps.lastIndexOf(Math.max(...ps)), mn = Math.min(...ps);
  const since = (() => { let i = ps.length - 1; while (i > 0 && ps[i - 1] === now) i--; return today - h[i][0]; })();
  if (Math.max(...ps) === mn) return `السعر ثابت على <b>${fmt(now)} ج</b> من ${days <= 1 ? 'النهارده' : days === 2 ? 'يومين' : days + ' أيام'} (من أول ما بدأنا نتابعه)`;
  const parts = [];
  if (now < ps[hiI]) parts.push(`نزل <b>${Math.round((ps[hiI] - now) / ps[hiI] * 100)}%</b> عن أعلى سعر شفناه (${fmt(ps[hiI])} ج ${h[hiI][0] === today - 1 ? 'امبارح' : 'يوم ' + dayDate(h[hiI][0], { weekday: 'long', day: 'numeric', month: 'long' })})`);
  else parts.push(`ده <b>أعلى سعر</b> شفناه`);
  parts.push(now === mn ? 'وده <b>أقل سعر</b> من أول ما بدأنا نتابعه' : `وأقل سعر كان ${fmt(mn)} ج`);
  if (since >= 1) parts.push(`وهو على السعر ده من ${since === 1 ? 'امبارح' : since === 2 ? 'يومين' : since + ' أيام'}`);
  return parts.join('، ');
}
// قايمة الأسعار يوم بيوم (الأحدث فوق)
function dayList(h, today) {
  const rows = h.slice().reverse().slice(0, 30).map(([d, p], i, A) => {
    const prev = A[i + 1], ch = prev ? p - prev[1] : 0;
    return `<div class="drow"><span>${dayName(d, today)}</span><b>${fmt(p)} ج</b><span class="${ch < 0 ? 'down' : ch > 0 ? 'up' : 'flat'}">${ch < 0 ? '▼ ' + fmt(-ch) : ch > 0 ? '▲ ' + fmt(ch) : '—'}</span></div>`;
  }).join('');
  return `<details class="days"><summary>📅 الأسعار يوم بيوم (${h.length} ${h.length <= 10 ? (h.length === 1 ? 'يوم' : h.length === 2 ? 'يومين' : 'أيام') : 'يوم'})</summary>${rows}</details>`;
}
// لمس الرسمة: أقرب يوم بيتكتب سعره فوق الرسمة
function bindChart(h, today) {
  const svg = $('#chartBox svg'), out = $('#readout'); if (!svg || !out) return;
  const vb = svg.viewBox.baseVal, cur = $('#cur'), dot = $('#curDot');
  const show = i => {
    const [d, p] = h[i], first = h[0][1];
    out.innerHTML = `<b>${fmt(p)} ج</b> <span>· ${dayName(d, today)}</span>${i > 0 && p !== first ? ` <span class="${p < first ? 'down' : 'up'}">${p < first ? '▼' : '▲'} ${Math.round(Math.abs(p - first) / first * 100)}% عن أول يوم</span>` : ''}`;
  };
  const move = e => {
    const r = svg.getBoundingClientRect(), px = (e.clientX - r.left) / r.width * vb.width;
    let i = 0; for (let k = 1; k < chartPts.length; k++) if (Math.abs(chartPts[k][0] - px) < Math.abs(chartPts[i][0] - px)) i = k;
    const [cx, cy] = chartPts[i];
    cur.setAttribute('x1', cx); cur.setAttribute('x2', cx); cur.setAttribute('visibility', 'visible');
    dot.setAttribute('cx', cx); dot.setAttribute('cy', cy); dot.setAttribute('visibility', 'visible');
    show(i);
  };
  const t = $('#touch');
  t.addEventListener('pointerdown', move); t.addEventListener('pointermove', move);
  show(h.length - 1);
}
let itemReq = 0;
async function openItem(pid, fromHash) {
  const it = D && D.items.find(x => x.pid === pid);
  if (!it) return;
  if (!fromHash) history.pushState({ i: 1 }, '', '#item=' + encodeURIComponent(pid));
  const el = $('#itemSheet'), req = ++itemReq;
  const why = (it.why || []).filter(w => !w.startsWith('📊'));
  const sc = it.sc ?? it.score;
  const adj = sc != null && it.score != null ? sc - it.score : 0;
  const others = (it.others && it.others.length ? it.others : it.other ? [{ s: it.other.s, p: it.other.p }] : []).filter(o => SITES[o.s]);
  const hid = !!(it.hid || localHid[pid]);
  el.innerHTML = `<header class="top"><div class="brand"><button class="iconbtn" id="closeItem" aria-label="رجوع">→</button><div><h1>${SITES[it.site]}</h1><div class="sub">${esc(CAT_AR[it.cat] || '')}</div></div></div></header>
  <main>
    <div class="ihead">${thumb(it.image, it.cat)}<div class="info"><div class="t full">${esc(it.title)}</div>
      <div class="pr"><b>${fmt(it.price)} ج</b>${it.was ? `<s>${fmt(it.was)}</s>` : ''}</div>
      ${it.unit ? `<div class="unit">${UNIT_AR[it.unit.k]} بـ ${it.unit.k === 'pc' ? it.unit.up.toFixed(2) : fmt(it.unit.up)} ج</div>` : ''}</div></div>
    ${sc ? `<div class="bigscore ${sc >= 8 ? 'hi' : sc >= 6 ? 'mid' : ''}"><b>${sc}</b><span>/10</span><div class="sub">${it.v === 'hot' ? '🔥 لقطة' : it.v === 'good' ? '✅ عرض كويس' : '🚫 ' + esc(it.reason || 'اتطنّش')}${adj < 0 ? ` · نزّلناها ${-adj} علشان بتطنّش ${esc(CAT_AR[it.cat] || 'القسم ده')} كتير` : adj > 0 ? ` · زوّدناها ${adj} علشان بتفتح ${esc(CAT_AR[it.cat] || 'القسم ده')} كتير` : ''}</div></div>` : ''}
    ${levelBox(it.lvl, it.price)}
    ${why.length ? `<div class="group whys">${why.map(w => `<div class="${w.startsWith('⚠') ? 'w' : ''}">${esc(w)}</div>`).join('')}</div>` : ''}
    ${D.readOnly ? '' : `<div class="acts"><button class="btn ghost" id="watchBtn">👁 تابعه في كل المواقع</button><button class="btn ghost" id="boughtBtn">🛒 اشتريته</button></div>
    <form class="form wform" id="iwform" hidden><label class="field"><span>ابعتلي إشعار لما سعره في أي موقع يوصل لـ (جنيه)</span><input type="number" id="iwt" inputmode="numeric" min="1" value="${Math.round(it.price * 0.9)}" required></label><button class="btn">تابع</button><div class="err" id="iwerr"></div></form>`}
    <div class="group"><h2>📈 سعره يوم بيوم</h2><div id="chartBox"><div class="nochart">بنجيب الأسعار…</div></div></div>
    ${others.length ? `<div class="group"><h2>🏪 نفس المنتج في مواقع تانية</h2>${others.map(o => `<a class="item orow" ${o.u ? `href="${esc(safeUrl(o.u))}" target="_blank" rel="noopener noreferrer"` : ''}><div class="lbl">${SITES[o.s]}<small>${o.p > it.price ? `أغلى بـ ${fmt(o.p - it.price)} ج` : o.p < it.price ? `أرخص بـ ${fmt(it.price - o.p)} ج` : 'نفس السعر'}</small></div><b>${fmt(o.p)} ج${o.u ? ' ↗' : ''}</b></a>`).join('')}</div>` : ''}
    <a class="btn" id="goSite" href="${esc(safeUrl(it.url))}" target="_blank" rel="noopener noreferrer">افتح في ${SITES[it.site]} ↗</a>
    <button class="btn ghost" id="hideBtn" style="margin-top:8px">${hid ? '↩ رجّعه للعروض' : '🚫 مش مهتم بده'}</button>
    ${D.guest || hid ? '' : '<p class="sub" style="text-align:center">لما تقول «مش مهتم» على كذا حاجة من نفس القسم، الأداة بتقلّل من عروضه لوحدها</p>'}
  </main>`;
  el.hidden = false; el.scrollTop = 0; document.body.style.overflow = 'hidden';
  $('#closeItem').onclick = () => history.back();
  $('#goSite').onclick = () => { if (!D.readOnly) api('/api/taste', { pid, act: 'open' }).catch(() => {}); };
  $('#hideBtn').onclick = () => hideItem(it, !hid);
  bindActs(it.pid, '#iwform', '#iwt', '#iwerr');
  const r = await api('/api/item?pid=' + encodeURIComponent(pid)).catch(() => null);
  if (req !== itemReq || el.hidden) return;
  const S = r && r.S, hp = r && r.ok ? r.h.map(x => x[1]) : [];
  $('#chartBox').innerHTML = r && r.ok ? (hp.length ? `<p class="trend">${trend(r.h, r.today)}</p>` : '') + chart(r.h, r.today, S)
    + (hp.length >= 2 ? `<div class="cstats"><span>أقل سعر <b>${fmt(Math.min(...hp))}</b></span>${S && S.n >= 2 ? `<span>متوسط الشهر <b>${fmt(S.avg)}</b></span>` : ''}<span>أعلى سعر <b>${fmt(Math.max(...hp))}</b></span></div>` : '')
    + (hp.length < 4 ? `<p class="sub chint">بنسجّل أقل سعر في كل يوم، والرسمة بتوضح أكتر يوم بعد يوم.</p>` : '') + (hp.length ? dayList(r.h, r.today) : '')
    : `<div class="nochart">${esc((r && r.error) || 'مقدرناش نجيب الأسعار، جرّب تاني')}</div>`;
  if (r && r.ok && hp.length >= 2) bindChart(r.h, r.today);
}
async function hideItem(it, on) {
  if (D.guest || D.readOnly) {
    if (on) localHid[it.pid] = Date.now(); else delete localHid[it.pid];
    saveLocalHid();
  } else {
    const r = await api('/api/taste', { pid: it.pid, act: on ? 'hide' : 'unhide' });
    if (!r.ok) return toast(r.error || 'حصلت مشكلة، جرّب تاني');
    D.taste = r.taste;
  }
  toast(on ? 'تمام ✓ مش هيظهرلك تاني في العروض' : 'رجع ✓');
  history.back();
  await load();
}
// ---------- 👁 تابعه في كل المواقع و 🛒 اشتريته ----------
async function doBought(pid) {
  const r = await api('/api/bought', { pid });
  if (!r.ok) return toast(r.error || 'حصلت مشكلة، جرّب تاني');
  D.bought = r.bought;
  toast(r.dup ? 'متسجّل قبل كده ✓' : r.saved ? `اتسجّل ✓ كده وفّرت ${fmt(r.saved)} ج 💰` : 'اتسجّل ✓', 3500);
}
async function doWatch(pid, target, errEl) {
  const r = await api('/api/watch', { pid, target });
  if (!r.ok) { if (errEl) errEl.textContent = r.error || 'حصلت مشكلة'; else toast(r.error || 'حصلت مشكلة', 3500); return false; }
  D.watch = r.watch; toast('تمام ✓ هندوّر عليه في كل المواقع كل لفّة، وأول ما يوصل للسعر هيجيلك إشعار', 4000);
  return true;
}
function bindActs(pid, f, i, e) {
  const w = $('#watchBtn'), b = $('#boughtBtn'), form = $(f); if (!w || !form) return;
  w.onclick = () => { form.hidden = !form.hidden; if (!form.hidden) $(i).select(); };
  b.onclick = () => doBought(pid);
  form.onsubmit = async ev => { ev.preventDefault(); if (await doWatch(pid, $(i).value, $(e))) form.hidden = true; };
}

// ---------- 🔎 دوّر على حاجة ----------
// بتكتب اسم أي حاجة ناوي تشتريها، واللفّة (سريعة من GitHub لو المنبّه متظبط، أو لفّة البيت الجاية) بتدوّر عليها في كل المواقع
let searchOpen = null;
function openSearch(id, fromHash) {
  if (!D || !D.searches) return;
  if (!fromHash) history.pushState({ q: 1 }, '', '#search' + (id ? '=' + encodeURIComponent(id) : ''));
  searchOpen = id || D.searches[0]?.id || null;
  const el = $('#searchSheet');
  el.innerHTML = `<header class="top"><div class="brand"><button class="iconbtn" id="closeSearch" aria-label="رجوع">→</button><div><h1>🔎 دوّر على حاجة</h1><div class="sub">هنجيبلك سعرها في كل المواقع ونقولك رخيص ولا غالي</div></div></div></header>
  <main><form class="form sform" id="sform"><label class="field"><span>اكتب اسم الحاجة اللي ناوي تشتريها</span><input type="search" id="sq" maxlength="60" placeholder="مثلاً: غسالة توشيبا 8 كيلو" enterkeyhint="search" required></label>
    <button class="btn">دوّر</button><div class="err" id="serr"></div></form><div id="slist"></div></main>`;
  el.hidden = false; el.scrollTop = 0; document.body.style.overflow = 'hidden';
  $('#closeSearch').onclick = () => history.back();
  $('#sform').onsubmit = async e => {
    e.preventDefault();
    const btn = e.target.querySelector('button'); btn.disabled = true;
    const r = await api('/api/search', { q: $('#sq').value });
    btn.disabled = false;
    if (!r.ok) { $('#serr').textContent = r.error || 'حصلت مشكلة'; return; }
    $('#serr').textContent = ''; $('#sq').value = '';
    D.searches = r.searches; searchOpen = r.id; renderSearch();
    toast(r.cached ? 'دوّرنا عليها من شوية، دي النتيجة ✓' : r.fast ? 'بدأنا ندوّر ✓ النتيجة هتوصلك إشعار خلال دقايق' : 'تمام ✓ هندوّر عليها في اللفّة الجاية (أقل من نص ساعة) ويجيلك إشعار', 4500);
  };
  renderSearch();
  if (!D.searches.length) setTimeout(() => $('#sq')?.focus(), 60);
}
function closeSearch() { $('#searchSheet').hidden = true; document.body.style.overflow = $('#settings').hidden && $('#itemSheet').hidden ? '' : 'hidden'; render(); }
// ---------- نتيجة البحث: مرتبة، ومقارنة بين المحلات، وكل واحد جنبه زرار «اطلب» ----------
const TRUST_AR = { amazon: 'أمازون نفسه', noon: 'noon express', jumia: 'جوميا إكسبريس', btech: 'بي تك نفسه', carrefour: 'كارفور نفسه', raya: 'راية نفسها', twob: '2B نفسها', dream: 'دريم نفسه' };
// الضمان: Prime (أمازون بيشحنه ويضمن الرجوع) > المحل نفسه بيبيع > مش عارفين البايع > بايع تاني
const trustRank = r => r.pr ? 3 : r.tr === true ? 2 : r.tr === false ? 0 : 1;
const trustTag = r => r.pr ? `${primeTag} أمازون بيشحنه` : r.tr === true ? `<span class="tok">✓ ${TRUST_AR[r.s] || 'بايع موثوق'}</span>` : r.tr === false ? '<span class="tbad">بايع تاني</span>' : r.sl ? `بايع: ${esc(r.sl)}` : '';
// «أحسن اختيار»: الدرجة من 10 (خصم حقيقي، أرخص من موقع تاني، البايع، التقييم) + رخيص/غالي
const valueOf = r => (r.sc || 1) + (r.lv?.lv === 'low' ? 1 : r.lv?.lv === 'high' ? -1 : 0);
const SORTS = {
  best: ['⭐ الأحسن', (a, b) => valueOf(b) - valueOf(a) || trustRank(b) - trustRank(a) || a.p - b.p],
  price: ['💰 الأرخص', (a, b) => a.p - b.p],
  safe: ['🛡️ الأضمن', (a, b) => trustRank(b) - trustRank(a) || (b.r || 0) - (a.r || 0) || a.p - b.p],
};
let ssort = (() => { try { return SORTS[localStorage.getItem('ssort')] ? localStorage.getItem('ssort') : 'best'; } catch (e) { return 'best'; } })(), ssite = 'all';
const orderBtn = (r, cls = '', label = `🛒 اطلب من ${SITES[r.s]} ↗`) => `<a class="obtn ${cls}" href="${esc(safeUrl(r.u))}" target="_blank" rel="noopener noreferrer">${label}</a>`;
const PICK_AR = { best: '⭐ أحسن اختيار', cheap: '💰 الأرخص', safe: '🛡️ الأضمن' };
// التلات اختيارات اللي فوق: أحسن اختيار (من بايع مضمون لو فيه)، والأرخص، والأضمن. لو نفس المنتج بيتكتب مرة واحدة بكل أوصافه
function searchPicks(res) {
  const ok = res.filter(r => !r.out && SITES[r.s]);
  if (!ok.length) return [];
  const by = k => [...ok].sort(SORTS[k][1]);
  const cheapL = by('price'), cheap = cheapL[0], safe = by('safe')[0];
  const sure = ok.filter(r => trustRank(r) >= 2), best = [...(sure.length ? sure : ok)].sort(SORTS.best[1])[0];
  const rate = r => r.r ? ` · ⭐ ${r.r}` : '';
  const next = cheapL.find(r => r.p > cheap.p);
  const P = [];
  const add = (r, k, why) => { const e = P.find(x => x.r.pid === r.pid); if (e) e.k.push(k); else P.push({ r, k: [k], why }); };
  add(best, 'best', [best.lv && best.lv.lv !== 'high' ? best.lv.why : '', trustRank(best) >= 2 ? 'بايع مضمون' : '', best.sc >= 6 ? `درجته ${best.sc}/10` : ''].filter(Boolean).join(' · ') + rate(best));
  add(cheap, 'cheap', (next ? `أرخص من اللي بعده بـ ${fmt(next.p - cheap.p)} ج` : 'أرخص حاجة لقيناها') + (trustRank(cheap) < 2 ? ' · اتأكد من البايع قبل ما تطلب' : ''));
  add(safe, 'safe', (safe.pr ? 'أمازون بيضمن الرجوع والاستبدال' : safe.tr === true ? 'المحل نفسه بيبيعه وبيضمنه' : 'أعلى تقييم لقيناه') + rate(safe));
  return P;
}
function pickCard(x) {
  const r = x.r;
  return `<div class="pick k-${x.k[0]}"><div class="pk">${x.k.map(k => `<span>${PICK_AR[k]}</span>`).join('')}</div>
    <div class="prow">${thumb(r.i, 'want')}<div class="info"><div class="t">${esc(r.t)}</div>
      <div class="pp"><b>${fmt(r.p)} ج</b>${r.w && r.w > r.p ? ` <s>${fmt(r.w)}</s>` : ''}</div>
      <div class="m">${SITES[r.s]}${trustTag(r) ? ' · ' + trustTag(r) : ''}</div>
      <div class="pw">${esc(x.why)}</div></div></div>${orderBtn(r, 'big')}</div>`;
}
// نفس المنتج في أكتر من مكان: صفوف جنب بعض بالسعر والفرق وزرار الطلب
function compareBox(L) {
  L = [...L].sort((a, b) => (a.out || 0) - (b.out || 0) || a.p - b.p);
  const lo = L.find(r => !r.out) || L[0], hi = Math.max(...L.filter(r => !r.out).map(r => r.p), lo.p), head = L.find(r => trustRank(r) >= 2) || lo;
  const where = new Set(L.map(r => r.s)).size;
  return `<div class="cmp"><div class="ch">${thumb(head.i, 'want')}<div class="info"><div class="t">${esc(head.t)}</div>
    <small>في ${where > 1 ? `${where} مواقع` : SITES[lo.s]}${L.length > where ? ` · ${L.length} بياعين` : ''}${hi > lo.p ? ` · الفرق لحد ${fmt(hi - lo.p)} ج` : ''}</small></div></div>
    ${L.map(r => `<div class="crow${r === lo ? ' top' : ''}${r.out ? ' out' : ''}"><div class="cs"><b>${SITES[r.s]}</b><small>${trustTag(r) || '&nbsp;'}</small></div>
      <div class="cp"><b>${fmt(r.p)} ج</b><small>${r.out ? '&nbsp;' : r === lo ? 'الأرخص ✓' : r.p > lo.p ? `+${fmt(r.p - lo.p)} ج` : 'نفس السعر'}</small></div>
      ${r.out ? '<span class="obtn off">خلصان</span>' : orderBtn(r, '', 'اطلب ↗')}</div>`).join('')}</div>`;
}
function searchRow(r) {
  return `<div class="sres${r.out ? ' out' : ''}"><a class="srow" href="${esc(safeUrl(r.u))}" target="_blank" rel="noopener noreferrer">${thumb(r.i, 'want')}
    <div class="info"><div class="t">${esc(r.t)}</div>
      <div class="m"><b>${fmt(r.p)} ج</b>${r.w && r.w > r.p ? ` <s>${fmt(r.w)}</s>` : ''} · ${SITES[r.s]}${trustTag(r) ? ' · ' + trustTag(r) : ''}${r.r ? ` · ⭐ ${r.r}` : ''} ${r.out ? '<span class="lvp high">خلصان</span>' : lvPill(r.lv)}</div>
      ${r.lv && !r.out ? `<div class="lw">${esc(r.lv.why)}</div>` : ''}</div></a>
    <div class="sacts" data-pid="${esc(r.pid)}" data-p="${r.p}">${r.out ? '' : orderBtn(r, '', '🛒 اطلب ↗')}<button type="button" class="link" data-act="watch">👁 تابعه</button><button type="button" class="link" data-act="buy">✅ اشتريته</button></div></div>`;
}
// المقارنة كرسالة (واتساب أو أي حاجة) فيها الأسعار ولينكات الطلب
function shareSearch(x) {
  const P = searchPicks(x.res || []);
  const lines = [`🔎 «${x.q}» — مقارنة من رادار العروض`, ''];
  for (const p of P) lines.push(`${p.k.map(k => PICK_AR[k]).join(' و')}: ${fmt(p.r.p)} ج في ${SITES[p.r.s]}${p.r.pr ? ' (Prime)' : p.r.tr === true ? ` (${TRUST_AR[p.r.s]})` : ''}`, p.r.t, safeUrl(p.r.u), '');
  const G = {}; for (const r of x.res || []) if (r.g && !r.out) (G[r.g] = G[r.g] || []).push(r);
  for (const L of Object.values(G).filter(L => L.length > 1).slice(0, 3)) lines.push('🏪 ' + L[0].t.slice(0, 70), L.sort((a, b) => a.p - b.p).map(r => `${SITES[r.s]} ${fmt(r.p)} ج`).join(' · '), '');
  const text = lines.join('\n').trim();
  if (navigator.share) { navigator.share({ title: 'مقارنة «' + x.q + '»', text }).catch(() => {}); return; }
  window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener');
}
function searchBody(x) {
  const res = (x.res || []).filter(r => SITES[r.s]);
  if (!res.length) return x.st === 'wait' ? '' : '<div class="sub" style="padding:10px 14px">ملقيناش حاجة بالاسم ده. جرّب اسم الماركة والموديل.</div>';
  const P = searchPicks(res);
  const G = {}; for (const r of res) if (r.g) (G[r.g] = G[r.g] || []).push(r);
  const groups = Object.values(G).filter(L => L.length > 1 && L.some(r => !r.out)).sort((a, b) => new Set(b.map(r => r.s)).size - new Set(a.map(r => r.s)).size || Math.min(...a.map(r => r.p)) - Math.min(...b.map(r => r.p))).slice(0, 6);
  const here = Object.keys(SITES).filter(k => res.some(r => r.s === k));
  if (ssite !== 'all' && !here.includes(ssite)) ssite = 'all';
  const list = res.filter(r => ssite === 'all' || r.s === ssite).sort((a, b) => (a.out || 0) - (b.out || 0) || SORTS[ssort][1](a, b));
  return `<div class="sbody">
    ${P.length ? `<div class="ssec">اختياراتنا ليك</div>${P.map(pickCard).join('')}` : ''}
    ${groups.length ? `<div class="ssec">🏪 نفس المنتج في أكتر من مكان</div>${groups.map(compareBox).join('')}` : ''}
    <div class="ssec">كل النتايج (${res.length})</div>
    <div class="schips">${Object.entries(SORTS).map(([k, v]) => `<button type="button" data-ssort="${k}" class="${k === ssort ? 'on' : ''}">${v[0]}</button>`).join('')}</div>
    ${here.length > 1 ? `<div class="schips sm">${['all', ...here].map(k => `<button type="button" data-ssite="${k}" class="${k === ssite ? 'on' : ''}">${k === 'all' ? 'كل المواقع' : SITES[k]} <span class="n">${k === 'all' ? res.length : res.filter(r => r.s === k).length}</span></button>`).join('')}</div>` : ''}
    <div class="slist2">${list.map(searchRow).join('')}</div>
    <button type="button" class="btn ghost sshare" data-sshare="${esc(x.id)}">📤 ابعت المقارنة (واتساب)</button></div>`;
}
function renderSearch() {
  const box = $('#slist'); if (!box) return;
  const L = D.searches || [];
  const later = HOME_ONLY.filter(k => D.settings.sites[k]).map(k => SITES[k]).join(' و');
  box.innerHTML = L.length ? L.map(x => {
    const open = x.id === searchOpen, res = x.res || [];
    const where = (x.sites || []).map(k => SITES[k]).filter(Boolean);
    const st = x.st === 'wait' ? `⏳ بندوّر… ${D.fast ? 'النتيجة هتوصلك إشعار خلال دقايق' : 'في اللفّة الجاية (أقل من نص ساعة)'}`
      : `✓ ${res.length} نتيجة من ${where.length > 3 ? where.length + ' مواقع' : where.join('، ') || 'المواقع'}${x.st === 'part' && later ? ` · ${later} في لفّة البيت الجاية` : ''} · ${ago(x.done)}`;
    return `<div class="sgroup${open ? ' open' : ''}"><div class="shead" data-sid="${esc(x.id)}" role="button" tabindex="0"><div><b>«${esc(x.q)}»</b><small>${st}</small></div><button class="x" data-sdel="${esc(x.id)}" aria-label="شيل">×</button></div>
      ${open ? searchBody(x) : ''}</div>`;
  }).join('') : `<div class="empty slim"><div class="big">🛍️</div><p>اكتب أي حاجة ناوي تشتريها، وهندوّر عليها في ${ALL_SITES_H}، ونقارنلك بينهم: الأرخص والأضمن وأحسن اختيار، وكل واحد جنبه زرار «اطلب».</p></div>`;
  box.querySelectorAll('[data-sid]').forEach(h => h.onclick = e => { if (e.target.closest('[data-sdel]')) return; searchOpen = searchOpen === h.dataset.sid ? null : h.dataset.sid; ssite = 'all'; renderSearch(); });
  box.querySelectorAll('[data-sdel]').forEach(b => b.onclick = async () => { const r = await api('/api/search/delete', { id: b.dataset.sdel }); if (r.ok) { D.searches = r.searches; renderSearch(); } });
  box.querySelectorAll('[data-ssort]').forEach(b => b.onclick = () => { ssort = b.dataset.ssort; try { localStorage.setItem('ssort', ssort); } catch (e) {} renderSearch(); });
  box.querySelectorAll('[data-ssite]').forEach(b => b.onclick = () => { ssite = b.dataset.ssite; renderSearch(); });
  box.querySelectorAll('[data-sshare]').forEach(b => b.onclick = () => { const x = L.find(y => y.id === b.dataset.sshare); if (x) shareSearch(x); });
  box.querySelectorAll('.sacts [data-act]').forEach(b => b.onclick = () => {
    const row = b.parentElement, pid = row.dataset.pid;
    if (b.dataset.act === 'buy') return doBought(pid);
    row.innerHTML = `<form class="inl"><input type="number" inputmode="numeric" min="1" value="${Math.round(+row.dataset.p * 0.9)}" aria-label="السعر اللي عاوزه"><button class="btn small">ابعتلي لما يوصل للسعر ده</button></form>`;
    const f = row.querySelector('form'); f.querySelector('input').select();
    f.onsubmit = async e => { e.preventDefault(); if (await doWatch(pid, f.querySelector('input').value)) renderSearch(); };
  });
}

function closeItem() { $('#itemSheet').hidden = true; document.body.style.overflow = $('#settings').hidden ? '' : 'hidden'; itemReq++; }

// ---------- بتابعها ----------
let wmode = 'q';
function renderWatch() {
  let h = '';
  for (const w of D.watch) {
    const reached = w.price != null && w.price <= w.target;
    if (w.q) {
      const pct = w.price != null ? Math.max(4, Math.min(100, Math.round(w.target / w.price * 100))) : 0;
      h += `<div class="wcard ${reached ? 'reached' : ''}">
        <a class="top-row" ${w.url ? `href="${esc(safeUrl(w.url))}" target="_blank" rel="noopener noreferrer"` : ''}>${w.image ? thumb(w.image, '') : '<div class="thumb"><span class="ph">🔎</span></div>'}
          <div class="info">${w.m ? `<div class="t">${esc(w.title || w.q)}</div><div class="q small">🔗 في كل المواقع${w.sites && w.sites.length ? ` · لقيناه في ${w.sites.map(k => SITES[k]).filter(Boolean).join('، ')}` : ''}</div>`
            : `<div class="q">🔎 ${esc(w.q)}</div><div class="t small">${w.title ? 'أرخص واحد لقيناه: ' + esc(w.title) : 'بندوّر عليه في كل المواقع… هيظهر بعد لفّة أو اتنين'}</div>`}
          <div class="pr">${w.price != null ? `<b>${fmt(w.price)} ج</b>${w.m && w.site ? ` <span class="sub">في ${SITES[w.site]}</span>` : ''} ${lvPill(w.lvl)}` : '<span class="sub">السعر: لسه</span>'}<span class="tgt">عاوزه بـ ${fmt(w.target)} ج</span></div></div></a>
        ${w.price != null ? `<div class="bar"><span style="width:${pct}%"></span></div>` : ''}
        <div class="foot"><span class="${reached ? 'good' : 'sub'}">${w.price == null ? '' : reached ? '✓ لقيناه بالسعر اللي عاوزه' : `باقي ${fmt(w.price - w.target)} ج`}${w.low && w.price != null && w.low < w.price ? ` · أقل سعر شفناه ${fmt(w.low)} ج` : ''}</span>
          <span class="sub">${w.err ? esc(w.err) : w.checked ? `${w.site ? SITES[w.site] + ' · ' : ''}${w.n ? w.n + ' نتيجة · ' : ''}اتشيّك ${ago(w.checked)}` : 'كل المواقع'}</span>
          ${D.readOnly ? '' : `<button class="link" data-del="${esc(w.id)}">شيل</button>`}</div></div>`;
      continue;
    }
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
  const byName = wmode === 'q';
  const form = `<form class="form" id="wform">
    <div class="seg wide" id="wmode"><button type="button" data-m="q" class="${byName ? 'on' : ''}">🔎 باسمه</button><button type="button" data-m="url" class="${byName ? '' : 'on'}">🔗 بلينك المنتج</button></div>
    ${byName ? `<label class="field"><span>اسم المنتج (هندوّر عليه في المواقع الخمسة)</span><input type="text" id="wq" placeholder="مثلاً: ايفون 15 برو 256" maxlength="60" required></label>`
      : `<label class="field"><span>لينك المنتج من أمازون أو نون</span><input type="url" id="wurl" placeholder="ألزق اللينك هنا" required></label>`}
    <label class="field"><span>السعر اللي عاوزه (جنيه)</span><input type="number" id="wtarget" inputmode="numeric" min="1" placeholder="مثلاً 12000" required></label>
    <button class="btn">تابع وابعتلي إشعار أول ما يوصله</button>
    <div class="err" id="werr"></div></form>`;
  if (D.guest) { $('#view').innerHTML = h || `<div class="empty slim"><div class="big">👁</div><p>مفيش منتجات بنتابعها دلوقتي.</p></div>`; return; }
  if (!D.watch.length) h = `<div class="empty slim"><div class="big">👁</div><p>اكتب اسم أي منتج (أو ألزق لينكه) وحط السعر اللي عاوزه، وأول ما أي موقع يوصله هيجيلك إشعار.</p></div>` + form;
  else h += `<details class="addw"><summary>➕ تابع منتج جديد</summary>${form}</details>`;
  $('#view').innerHTML = h;
  $('#wform').onsubmit = async e => {
    e.preventDefault();
    const r = await api('/api/watch', wmode === 'q' ? { q: $('#wq').value, target: $('#wtarget').value } : { url: $('#wurl').value, target: $('#wtarget').value });
    if (!r.ok) { $('#werr').textContent = r.error || 'حصلت مشكلة'; return; }
    D.watch = r.watch; toast('تمام ✓ هنشيّك عليه كل لفّة'); render();
  };
  document.querySelectorAll('#wmode [data-m]').forEach(b => b.onclick = () => { wmode = b.dataset.m; renderWatch(); const d = $('details.addw'); if (d) d.open = true; });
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
const SHARE_TEXT = 'رادار العروض 📡 بيلف على ' + ALL_SITES + ' ويطلّعلك العروض الحقيقية بس. افتح اللينك ودوس «ثبّت»:';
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
    <p class="sub" style="text-align:center">بنتابع ${fmt(D.tracked || 0)} منتج في ${ALL_SITES_H}${D.lastRun ? ` · آخر لفّة ${ago(D.lastRun.at)}` : ''}</p>
  </main>`;
  bindSettings();
}

// ذوقك: اللي الأداة اتعلمته من «مش مهتم» ومن المنتجات اللي بتفتحها
function tasteGroup() {
  const T = D.taste; if (!T) return '';
  const adj = Object.entries(T.adj || {});
  return `<div class="group" id="taste"><h2>🧠 ذوقك</h2>
    <div class="sub" style="padding:0 14px 8px">لما تدوس «مش مهتم» على منتج، أو تفتح منتجات من قسم كتير، الأداة بتعلّي أو تنزّل درجة عروضه. اللي بيقل عن 4 من 10 مبيجيلوش إشعار.</div>
    ${adj.length ? adj.map(([c, a]) => `<div class="item"><div class="lbl">${esc(CAT_AR[c] || c)}<small>${a < 0 ? 'بتطنّش منه كتير' : 'بتفتح منه كتير'}</small></div><b class="${a < 0 ? 'bad' : 'good'}">${a > 0 ? '+' : '−'}${Math.abs(a)}</b></div>`).join('')
      : '<div class="item"><div class="lbl">لسه متعلمناش حاجة<small>دوس على أي عرض مش عاجبك وقول «مش مهتم»</small></div></div>'}
    ${T.hidden ? `<div class="item"><div class="lbl">طنّشت ${T.hidden} منتج<small>مش بيظهروا في العروض ومبيجيلكش عليهم إشعار</small></div><button class="btn small ghost" id="tasteReset">ابدأ من الأول</button></div>` : ''}
  </div>`;
}

// 💰 اللي اشتريته ووفّرت فيه كام
function boughtGroup() {
  const B = D.bought; if (!B) return '';
  return `<div class="group" id="boughtG"><h2>💰 اللي اشتريته</h2>
    ${B.n ? `<div class="item"><div class="lbl">وفّرت <b class="good">${fmt(B.total)} ج</b><small>من ${B.n} ${B.n === 1 ? 'حاجة' : 'حاجات'} اشتريتها من العروض${B.week ? ` · الأسبوع ده ${fmt(B.week)} ج` : ''}. الفرق بين اللي دفعته وسعرها العادي (أو سعرها في الموقع التاني)</small></div></div>`
      + B.list.map(b => `<div class="item"><div class="lbl">${esc(b.t)}<small>${fmt(b.p)} ج · ${SITES[b.s] || ''} · ${b.sv ? `وفّرت ${fmt(b.sv)} ج` : 'من غير توفير محسوب'} · ${ago(b.at)}</small></div><button class="link" data-bdel="${esc(b.id)}">شيل</button></div>`).join('')
      : '<div class="item"><div class="lbl">لسه مسجّلتش حاجة<small>لما تشتري حاجة من العروض، افتحها ودوس «🛒 اشتريته» علشان نحسبلك وفّرت كام</small></div></div>'}
  </div>`;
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
      <div class="item"><div class="lbl">بايع موثوق بس<small>Prime أمازون (أعلى ثقة)، أمازون نفسه، noon express، جوميا إكسبريس، وبي تك وكارفور وراية و<bdi>2B</bdi> ودريم لما يبيعوا بنفسهم</small></div>${sw('trustedOnly', S.trustedOnly, ro)}</div>
    </div>
    ${words('want', '🔎 دوّرلي على', 'كل لفّة بتدوّر على كلمة منهم في أمازون ونون')}
    ${words('ban', '🚫 طنّش أي حاجة فيها', 'أي منتج اسمه فيه كلمة من دول بيتطنّش')}
    <div class="group"><h2>الإشعارات</h2>
      <div class="item"><div class="lbl">الإشعارات على الموبايل ده<small>${pushState === 'on' ? '✓ شغالة' : pushState === 'denied' ? 'مقفولة من إعدادات الموبايل' : pushState === 'unsupported-ios-browser' ? 'ضيف الأداة للشاشة الرئيسية الأول' : pushState === 'unsupported' ? 'المتصفح ده مبيدعمش الإشعارات' : 'مش متفعّلة'}</small></div>
        ${ro ? '' : pushState === 'on' ? `<button class="btn small ghost" id="testPush">ابعت تجربة</button>` : (pushState === 'off' ? `<button class="btn small" id="pushBtn2">فعّل</button>` : '')}</div>
      <div class="item"><div class="lbl">اللقطات بس<small>لو مقفول هيوصلك كمان على العروض الكويسة</small></div>${sw('n:hotOnly', S.notify.hotOnly, ro)}</div>
      <div class="item"><div class="lbl">ساعات هدوء<small>من 12 بالليل لـ 8 الصبح: اللي يجي فيها يتجمع ويوصلك الصبح</small></div>${sw('n:quiet', S.notify.quiet, ro)}</div>
      <div class="item"><div class="lbl">المنتجات اللي بتابعها<small>إشعار أول ما المنتج يوصل للسعر اللي عاوزه</small></div>${sw('n:watch', S.notify.watch, ro)}</div>
      <div class="item"><div class="lbl">☀️ أحسن 5 عروض كل يوم الصبح<small>إشعار واحد الساعة 9 (بيوصل كمان للي بعتله اللينك)</small></div>${sw('n:digest', S.notify.digest, ro)}</div>
      <div class="item"><div class="lbl">📅 ملخص كل جمعة<small>أحسن عروض الأسبوع، واللي بتتابعه ونزل، ووفّرت كام (الساعة 10 الصبح)</small></div>${sw('n:weekly', S.notify.weekly, ro)}</div>
      <div class="item"><div class="lbl">🛎️ قولّي لو حاجة وقفت<small>كمبيوتر البيت وقف، أو موقع بقاله 6 ساعات مقفول، أو اللفّات وقفت (ليك انت بس)</small></div>${sw('n:alerts', S.notify.alerts, ro)}</div>
    </div>
    ${boughtGroup()}
    ${tasteGroup()}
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
  root.querySelectorAll('[data-bdel]').forEach(b => b.onclick = async () => { const r = await api('/api/bought/delete', { id: b.dataset.bdel }); if (r.ok) { D.bought = r.bought; renderSettings(); $('#boughtG')?.scrollIntoView({ block: 'start' }); } });
  if ($('#tasteReset')) $('#tasteReset').onclick = async () => {
    if (!confirm('تمسح كل اللي الأداة اتعلمته؟ المنتجات اللي طنّشتها هترجع تظهر')) return;
    const r = await api('/api/taste', { act: 'reset' }); if (r.ok) { D.taste = r.taste; renderSettings(); toast('اتمسح ✓'); load(); }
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
window.addEventListener('popstate', () => {
  if (!location.hash.startsWith('#item=') && !$('#itemSheet').hidden) closeItem();
  if (location.hash !== '#settings' && !$('#settings').hidden) closeSettings();
  if (!location.hash.startsWith('#search') && !$('#searchSheet').hidden) closeSearch();
});
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && K) load(); });
// كل دقيقة (وكل 20 ثانية لو فيه بحث لسه بيتدوّر عليه)
let tickN = 0;
setInterval(() => { tickN++; const waiting = D && (D.searches || []).some(x => x.st === 'wait'); if (document.visibilityState === 'visible' && K && $('#settings').hidden && $('#itemSheet').hidden && (waiting || tickN % 3 === 0)) load(); }, 20000);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
(async () => {
  try { await Promise.race([checkPush(), new Promise(r => setTimeout(r, 3000))]); } catch (e) {}
  await load();
  if (location.hash === '#settings' && D) openSettings();
  else if (location.hash === '#watch') { history.replaceState(null, '', location.pathname + location.search); goTo('#watch'); }
})();
