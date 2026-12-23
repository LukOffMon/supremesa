/* Supremesa — copia de la app en el equipo: abre al instante y sin internet.
   Cada versión se guarda completa y aparte, así nunca se mezclan archivos de dos versiones.
   La nueva se descarga en segundo plano y espera; js/instalar.js decide cuándo cambiar (nunca a media cuenta).
   construir-web.js escribe BUILD y FILES. Con BUILD = 0 (desarrollo) siempre se usa la red. */
const BUILD = 1798062555;
const FILES = ["css/app.css","fonts/LICENSE-figtree.txt","fonts/figtree.woff2","icons/apple-180.png","icons/icon-192.png","icons/icon-512-full.png","icons/icon-512.png","icons/icon-full.svg","icons/icon.svg","icons/logo-claro.svg","icons/logo.svg","index.html","js/admin.js","js/app.js","js/bienvenida.js","js/cloud.js","js/instalar.js","js/menu.js","js/ops.js","js/patch.js","js/plus.js","js/pos.js","js/qrcore.js","js/store.js","js/sync.js","js/ui.js","js/version.js","manifest.webmanifest","menu.html","vendor/qrcode.js"];
const CACHE = 'supremesa-' + BUILD;
const base = new URL('./', self.location).href;

self.addEventListener('install', (e) => {
  if (!BUILD) return self.skipWaiting();
  // cache: 'reload' evita que el navegador entregue una copia vieja de su propia caché.
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(FILES.map(async (f) => {
    const r = await fetch(new Request(base + f, { cache: 'reload' }));
    if (!r.ok) throw new Error(f + ': ' + r.status);
    await c.put(base + f, r);
  }))));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k.startsWith('supremesa-') && k !== CACHE && k !== 'supremesa-datos').map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('message', (e) => { if (e.data === 'aplicar') self.skipWaiting(); });

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/api/')) return;
  const file = url.origin + url.pathname + (url.pathname.endsWith('/') ? 'index.html' : '');
  e.respondWith((async () => {
    if (BUILD) {
      const hit = await (await caches.open(CACHE)).match(file);
      if (hit) return hit;
    }
    // Lo que no es de la app (demos, nube.json): red primero y la última copia si no hay.
    const extra = await caches.open('supremesa-datos');
    try {
      const r = await fetch(e.request);
      if (r.ok) extra.put(file, r.clone());
      return r;
    } catch (err) {
      const old = await extra.match(file);
      if (old) return old;
      throw err;
    }
  })());
});
