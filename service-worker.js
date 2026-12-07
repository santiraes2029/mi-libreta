// Modo sin conexión: guarda la app en caché y la sirve desde ahí.
// Al cambiar cualquier archivo, sube VERSION para que los móviles descarguen la nueva versión.
const VERSION = 'v2';
const CACHE = `mi-libreta-${VERSION}`;
const ARCHIVOS = [
  './',
  'index.html',
  'manifest.json',
  'css/styles.css',
  'js/app.js',
  'js/storage.js',
  'js/utils.js',
  'js/sobres.js',
  'js/gastos.js',
  'js/deseos.js',
  'js/metas.js',
  'js/resumen.js',
  'js/recordatorios.js',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((claves) => Promise.all(claves.filter((k) => k.startsWith('mi-libreta-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Primero la caché (rápido y sin conexión) y, de fondo, se actualiza desde la red.
self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  e.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const guardada = await cache.match(request, { ignoreSearch: true })
        ?? (request.mode === 'navigate' ? await cache.match('index.html') : undefined);
      const red = fetch(request)
        .then((res) => {
          if (res.ok) cache.put(request, res.clone());
          return res;
        })
        .catch(() => guardada);
      if (guardada) {
        e.waitUntil(red.catch(() => {}));
        return guardada;
      }
      return red;
    }),
  );
});

// Al tocar una notificación, abre (o enfoca) la app en la pantalla indicada.
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.url ?? './', self.registration.scope).href;
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((ventanas) => {
      const v = ventanas[0];
      if (v) return v.navigate(url).then((w) => (w ?? v).focus()).catch(() => v.focus());
      return self.clients.openWindow(url);
    }),
  );
});
