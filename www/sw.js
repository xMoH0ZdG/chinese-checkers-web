/* Network-first for navigations and app files (HTML/JS/CSS/manifest); cache fallback when offline.
   Icons stay cache-first. Old caches are dropped on activate. */
const CACHE = 'cc-v15';
const ASSETS = ['./', 'index.html', 'css/style.css?v=15', 'js/engine.js?v=15', 'js/ai.js?v=15', 'js/app.js?v=15', 'manifest.json',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function isAppRequest(req, url) {
  if (req.mode === 'navigate' || req.destination === 'document') return true;
  const p = url.pathname;
  if (/\.(?:html|js|css)$/.test(p)) return true;
  if (p.endsWith('/manifest.json') || p.endsWith('manifest.json')) return true;
  if (p.endsWith('/')) return true;
  return false;
}

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const url = new URL(e.request.url);
  if (isAppRequest(e.request, url)) {
    e.respondWith(
      fetch(e.request).then((res) => {
        if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
        return res;
      }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || caches.match('index.html') || caches.match('./')))
    );
    return;
  }
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => {
    const net = fetch(e.request).then((res) => {
      if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
      return res;
    }).catch(() => hit);
    return hit || net;
  }));
});
