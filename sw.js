// Offline support: keeps the app files on the phone so it opens without internet.
// Your stock data is NOT here — it is stored in the phone's app storage (IndexedDB).
const CACHE = 'station-stock-v4';
const FILES = ['./', './index.html', './manifest.webmanifest', './logo.png', './icon-192.png', './icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

function fresh(req, key) {
  return fetch(req, { cache: 'no-cache' }).then(res => {
    if (res && res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(CACHE).then(c => c.put(key || req, copy)); }
    return res;
  });
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const isPage = req.mode === 'navigate' || /\/(index\.html)?$/.test(new URL(req.url).pathname);
  if (isPage) {
    // App page: try the internet first (max 3 s) so updates show at once; otherwise use the saved copy.
    e.respondWith(new Promise(resolve => {
      let done = false;
      const fallback = () => caches.match('./index.html').then(r => { if (!done) { done = true; resolve(r || new Response('Offline', { status: 503 })); } });
      const t = setTimeout(fallback, 3000);
      fresh(req, './index.html').then(res => { if (!done && res && res.ok) { done = true; clearTimeout(t); resolve(res); } else if (!done) { clearTimeout(t); fallback(); } })
        .catch(() => { clearTimeout(t); fallback(); });
    }));
    return;
  }
  // Icons and other files: saved copy first, refresh in the background.
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(cached => {
    const net = fresh(req).catch(() => null);
    if (cached) { e.waitUntil(net); return cached; }
    return net.then(r => r || new Response('Offline', { status: 503 }));
  }));
});
