const CACHE_NAME = 'hydcircle-v2-static-v2';
const PRECACHE_URLS = [
  '/hydcircle-mark.svg',
  '/icons/apple-touch-icon.png',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-512-maskable.png',
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .catch(() => {})
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== CACHE_NAME)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;

  // Strictly bypass non-GET requests
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Strictly bypass cross-origin (Supabase Auth/REST/Realtime/Storage, Firebase, Meta)
  if (url.origin !== self.location.origin) return;
  if (url.hostname.includes('supabase.co')) return;

  // Next dev reuses chunk URLs across edits. Always load current JS and CSS locally.
  if (
    (url.hostname === '127.0.0.1' || url.hostname === 'localhost' || url.hostname === '[::1]') &&
    url.pathname.startsWith('/_next/static/')
  ) {
    return;
  }

  // Strictly bypass API routes, auth callbacks, admin portal, HMR, and RSC flight payloads
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/auth/') ||
    url.pathname.startsWith('/admin') ||
    url.pathname.startsWith('/_next/webpack-hmr') ||
    url.searchParams.has('_rsc') ||
    req.headers.get('RSC') === '1'
  ) {
    return;
  }

  const isStaticAsset =
    url.pathname.startsWith('/_next/static/') ||
    url.pathname.startsWith('/icons/') ||
    /\.(?:png|svg|jpg|jpeg|webp|ico|woff2?)$/i.test(url.pathname);

  if (isStaticAsset) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && res.status === 200) {
            const clone = res.clone();
            caches
              .open(CACHE_NAME)
              .then((cache) => cache.put(req, clone))
              .catch(() => {});
          }
          return res;
        });
      })
    );
  }
});
