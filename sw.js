// Docket service worker — caches the app shell so it works offline and
// so Chrome treats it as an installable app instead of a throwaway tab.
//
// IMPORTANT: bump CACHE_NAME (e.g. v2 -> v3) any time index.html is updated
// on GitHub. Changing this file's content is what makes the browser notice
// there's a new version and re-run install/activate — without that, it will
// keep serving the old cached copy forever.

const CACHE_NAME = 'docket-shell-v4';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((names) =>
      Promise.all(names.filter((n) => n !== CACHE_NAME).map((n) => caches.delete(n)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if(req.method !== 'GET' || new URL(req.url).origin !== self.location.origin){
    return; // let third-party requests (like the pdf.js CDN) pass straight through
  }

  const isHtmlRequest = req.mode === 'navigate' || req.url.endsWith('/') || req.url.endsWith('index.html');

  if(isHtmlRequest){
    // Network-first for the app shell HTML: always try to get the latest
    // version first, only falling back to the cached copy if offline.
    event.respondWith(
      fetch(req).then((res) => {
        if(res && res.status === 200){
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return res;
      }).catch(() => caches.match(req))
    );
    return;
  }

  // Cache-first for other static assets (icons, manifest) — these rarely change.
  event.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req).then((res) => {
        if(res && res.status === 200){
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return res;
      }).catch(() => cached);
      return cached || network;
    })
  );
});
