const CACHE = 'mis-pwa-v92';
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
    })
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
  /* Проверочные запросы страницы (mischk) всегда идут в сеть без кэша —
     иначе проверка обновления сравнивала бы кэш с самим собой. */
  if (url.searchParams.has('mischk')) return;
  const isCdn = CDN_HOSTS.includes(url.hostname);
  if (!isCdn && url.origin !== self.location.origin) return;
  /* Страница: сначала сеть, кэш — только если сеть недоступна.
     Это защищает от ситуации, когда браузер показывает старую копию HTML. */
  if (e.request.mode === 'navigate') {
    e.respondWith(
      fetch(e.request).then(resp => {
        if (resp && resp.ok) {
          const copy = resp.clone();
          caches.open(CACHE).then(c => c.put(e.request, copy));
        }
        return resp;
      }).catch(() => caches.match(e.request).then(r => r || caches.match('./index.html')))
    );
    return;
  }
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

self.addEventListener('message', e => {
  if (e.data === 'SKIP_WAITING') self.skipWaiting();
});
