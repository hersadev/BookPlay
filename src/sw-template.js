/* Service worker de BookPlay: la app funciona sin conexión y guarda las portadas ya vistas. */
const CACHE = 'bookplay-__VERSION__';
const COVERS = 'bookplay-covers';
const MAX_COVERS = 600;
const PRECACHE = __PRECACHE__;
const COVER_HOSTS = ['covers.openlibrary.org', 'archive.org', 'books.google.com', 'books.googleusercontent.com'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== COVERS).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const isCover = (url) => COVER_HOSTS.some((h) => url.hostname === h || url.hostname.endsWith(`.${h}`));

/** Borra las portadas más antiguas si hay demasiadas. */
async function trimCovers() {
  const cache = await caches.open(COVERS);
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_COVERS)).map((k) => cache.delete(k)));
}

/**
 * Portadas: caché primero. Se piden en modo CORS para poder guardarlas sin el relleno
 * de las respuestas opacas; si el servidor no lo permite, se sirven sin guardar.
 */
async function cover(request) {
  const cache = await caches.open(COVERS);
  const hit = await cache.match(request.url);
  if (hit) return hit;
  try {
    const res = await fetch(request.url, { mode: 'cors', credentials: 'omit' });
    if (res.ok) {
      await cache.put(request.url, res.clone());
      trimCovers();
    }
    return res;
  } catch {
    return fetch(request);
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  if (url.origin !== self.location.origin) {
    if (request.destination === 'image' && isCover(url)) event.respondWith(cover(request));
    return;
  }

  // Navegación: red primero (para recibir versiones nuevas), caché si no hay conexión.
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match('index.html')));
    return;
  }

  // Recursos de la app: caché primero, y lo nuevo se guarda para la próxima vez.
  event.respondWith(
    caches.match(request).then(
      (hit) =>
        hit ||
        fetch(request).then((res) => {
          if (res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return res;
        }),
    ),
  );
});
