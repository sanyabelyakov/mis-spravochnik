const CACHE = 'mis-pwa-v78';
const ASSETS = ['./', './index.html', './manifest.json', './icon-mis-192.png', './icon-mis-512.png', './icon-mis-180.png'];
const CDN_URLS = [
  'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js',
  'https://unpkg.com/xlsx@0.18.5/dist/xlsx.full.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'
];
const CDN_HOSTS = ['cdn.jsdelivr.net', 'unpkg.com', 'cdnjs.cloudflare.com'];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE).then(async cache => {
      await Promise.all(ASSETS.map(u => cache.add(u).catch(() => {})));
      await Promise.all(CDN_URLS.map(u =>
        caches.match(u).then(hit => hit ? undefined : cache.add(u).catch(() => {}))
      ));
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  const isCdn = CDN_HOSTS.includes(url.hostname);
  if (!isCdn && url.origin !== self.location.origin) return;
  e.respondWith(
    caches.open(CACHE).then(async cache => {
      const cached = await cache.match(e.request);
      const network = fetch(e.request).then(resp => {
        if (resp && (resp.ok || isCdn)) cache.put(e.request, resp.clone());
        return resp;
      }).catch(() => undefined);
      return cached || network.then(r => r || Response.error());
    })
  );
});
