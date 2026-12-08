const CACHE_VERSION = 'uwu-gt-v1';

const APP_SHELL_URLS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icons/icon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-192.png',
  '/icons/icon-maskable-512.png',
];

const STATIC_ASSET_REGEX = /\.(?:js|mjs|css|woff2?|ttf|eot|png|jpg|jpeg|webp|svg|ico|webmanifest)$/i;
const FONT_ORIGINS = ['https://fonts.googleapis.com', 'https://fonts.gstatic.com'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) => cache.addAll(APP_SHELL_URLS))
      .catch(() => undefined),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_VERSION)
            .map((oldKey) => caches.delete(oldKey)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  const isSameOrigin = url.origin === self.location.origin;
  const isFontOrigin = FONT_ORIGINS.includes(url.origin);

  if (!isSameOrigin && !isFontOrigin) return;

  // Network-First for HTML navigation requests so deployments update immediately
  const acceptHeader = request.headers.get('accept') || '';
  const isNavigation =
    request.mode === 'navigate' ||
    (isSameOrigin && acceptHeader.includes('text/html'));

  if (isNavigation) {
    event.respondWith(
      fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.ok) {
            const copy = networkResponse.clone();
            caches.open(CACHE_VERSION).then((cache) => {
              cache.put('/index.html', copy);
            });
          }
          return networkResponse;
        })
        .catch(async () => {
          const cachedExact = await caches.match(request);
          if (cachedExact) return cachedExact;
          const cachedShell = await caches.match('/index.html');
          if (cachedShell) return cachedShell;
          return caches.match('/');
        }),
    );
    return;
  }

  // Cache-First for static JS/CSS/font/icon assets
  const isStaticAsset =
    isFontOrigin ||
    STATIC_ASSET_REGEX.test(url.pathname) ||
    url.pathname.startsWith('/assets/');

  if (isStaticAsset) {
    event.respondWith(
      caches.match(request).then((cachedResponse) => {
        if (cachedResponse) {
          return cachedResponse;
        }
        return fetch(request).then((networkResponse) => {
          if (
            networkResponse &&
            (networkResponse.ok || networkResponse.type === 'opaque')
          ) {
            const copy = networkResponse.clone();
            caches.open(CACHE_VERSION).then((cache) => {
              cache.put(request, copy);
            });
          }
          return networkResponse;
        });
      }),
    );
  }
});
