/* Supremesa POS — funciona sin internet: red primero, copia guardada si no hay conexión. */
const CACHE = 'supremesa-v7';
const FILES = ['./', 'index.html', 'css/app.css', 'js/patch.js', 'js/qrcore.js', 'js/store.js', 'js/ui.js', 'js/sync.js', 'js/cloud.js', 'js/app.js', 'js/pos.js', 'js/ops.js', 'js/admin.js', 'js/plus.js', 'menu.html', 'js/menu.js', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'vendor/qrcode.js'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/api/')) return;
  e.respondWith(fetch(e.request).then((r) => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('index.html'))));
});
