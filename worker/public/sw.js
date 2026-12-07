// Service Worker: الإشعارات + تشغيل الأداة بسرعة (الصفحة من النت الأول، ولو مفيش نت من النسخة المحفوظة)
const CACHE = 'radar-v11';
const SHELL = ['/', '/style.css?v=14', '/app.js?v=14', '/icon-192.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).catch(() => {})); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(L => Promise.all(L.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/') || u.pathname === '/manifest.webmanifest') return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(u.pathname === '/' ? '/' : e.request, c)); } return r; })
    .catch(() => caches.match(u.pathname === '/' ? '/' : e.request)));
});
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data.json(); } catch (x) { d = { title: 'رادار العروض', body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'رادار العروض', {
    body: d.body || '', icon: '/icon-192.png', badge: '/badge.png', image: d.image || undefined,
    tag: d.tag || undefined, renotify: !!d.tag, dir: 'rtl', lang: 'ar', data: { url: d.url || '/' },
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/';
  e.waitUntil((async () => {
    const u = new URL(url, location.origin);
    if (u.origin === location.origin) {
      const L = await clients.matchAll({ type: 'window', includeUncontrolled: true });
      const c = L.find(x => 'focus' in x);
      if (c) {
        await c.focus().catch(() => {});
        // الأداة مفتوحة: نقولها تفتح صفحة المنتج من غير ما تتحمّل من الأول
        if (u.hash && new URL(c.url).pathname === u.pathname) return c.postMessage({ go: u.hash });
        if (c.navigate && await c.navigate(url).then(() => true, () => false)) return;
      }
    }
    return clients.openWindow(url);
  })());
});
