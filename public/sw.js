const CACHE_NAME = 'hydcircle-shell-v1';

const SHELL_ASSETS = [
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-512-maskable.png',
  '/hydcircle-emblem.png',
];

const BYPASS_PATH_PATTERNS = [
  '/rest/',
  '/auth/',
  '/storage/',
  '/realtime/',
  '/api/',
];

function shouldBypassRequest(request) {
  if (request.method !== 'GET') return true;

  const url = new URL(request.url);

  // Never intercept Supabase or third-party API hosts
  if (
    url.hostname.endsWith('.supabase.co') ||
    url.hostname.endsWith('.supabase.in') ||
    url.origin !== self.location.origin
  ) {
    return true;
  }

  // Never cache live API, auth, storage, or realtime endpoints
  for (const segment of BYPASS_PATH_PATTERNS) {
    if (url.pathname.includes(segment)) return true;
  }

  return false;
}

function buildOfflineResponse() {
  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>HydCircle — Offline</title>
    <style>
      body {
        margin: 0;
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        background: #0c0f17;
        color: #f1f5f9;
        font-family: system-ui, -apple-system, sans-serif;
        padding: 24px;
      }
      .card {
        max-width: 360px;
        width: 100%;
        background: #141925;
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 20px;
        padding: 28px 24px;
        text-align: center;
      }
      h1 { margin: 0 0 8px; font-size: 20px; }
      p { margin: 0 0 20px; font-size: 14px; color: #94a3b8; line-height: 1.5; }
      button {
        border: 0;
        border-radius: 12px;
        background: #7c3aed;
        color: #fff;
        font-weight: 600;
        font-size: 14px;
        padding: 10px 18px;
        cursor: pointer;
      }
    </style>
  </head>
  <body>
    <main class="card">
      <h1>HydCircle is offline</h1>
      <p>Check your internet connection to load live Hyderabad posts, Public Stories, and DMs.</p>
      <button type="button" onclick="window.location.reload()">Try Again</button>
    </main>
  </body>
</html>`;
  return new Response(html, {
    status: 503,
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (shouldBypassRequest(event.request)) return;

  // Network-first for HTML navigations with clean offline fallback
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request).catch(() => buildOfflineResponse())
    );
    return;
  }

  // Cache-first with background refresh for same-origin static assets
  const url = new URL(event.request.url);
  const isStaticAsset =
    url.pathname.startsWith('/_next/static/') ||
    url.pathname.startsWith('/icons/') ||
    /\.(?:png|svg|ico|webp|jpg|jpeg|woff2|css|js)$/.test(url.pathname);

  if (!isStaticAsset) return;

  event.respondWith(
    caches.match(event.request).then((cached) => {
      const networkFetch = fetch(event.request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return response;
        })
        .catch(() => cached);

      return cached || networkFetch;
    })
  );
});
