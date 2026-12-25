/* Мой справочник МИС — service worker v136
   Навигация: СНАЧАЛА КЭШ (мгновенный запуск, офлайн, ручное обновление по кнопке).
   Обновление: новый воркер ставится и ЖДЁТ; активация — только по команде
   SKIP_WAITING из приложения (кнопка «Обновить»). Отказ = работа на старой версии. */

const CACHE = 'mis-pwa-v136';
const VERSION_LABEL = 'v136';
const PAGE = './index.html';
const CDN = [
  'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js',
  'https://unpkg.com/xlsx@0.18.5/dist/xlsx.full.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js'
];

self.addEventListener('install', e => {
  e.waitUntil(Promise.all([
    caches.open(CACHE).then(c =>
      Promise.all(['./manifest.json'].map(u => c.add(u).catch(function(){})))
        .then(() => c.add(PAGE + '?mischk=' + Date.now()).catch(function(){}))
    ),
    caches.open(CACHE + '-cdn').then(c =>
      Promise.all(CDN.map(u => c.add(u).catch(function(){})))
    )
  ]).then(function(){
    return self.clients.matchAll({ includeUncontrolled: true }).then(function(cs){
      cs.forEach(function(c){
        try { c.postMessage({ type: 'NEW_VERSION', version: VERSION_LABEL }); } catch(_) {}
      });
    });
  }));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(ks =>
      Promise.all(ks.filter(k => k !== CACHE && k !== CACHE + '-cdn').map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  if (/sw\.js/.test(e.request.url)) return;
  var isCDN = /^https:\/\/(cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com)\//.test(e.request.url);

  if (e.request.mode === 'navigate') {
    // Страница приложения: сначала кэш — запуск мгновенный и офлайн.
    // Свежая версия попадает в кэш только при установке нового воркера
    // (install) или по кнопке «Обновить», поэтому старая версия остаётся рабочей.
    e.respondWith(caches.match(PAGE, { ignoreSearch: true }).then(function(m){
      if (m) return m;
      return fetch(e.request).then(function(r){
        if (r && r.ok && r.type === 'basic') {
          var cl = r.clone();
          caches.open(CACHE).then(function(c){ c.put(PAGE, cl); });
        }
        return r;
      }).catch(function(){
        return new Response('Офлайн: приложение ещё не установлено',
          { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      });
    }));
    return;
  }

  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(function(m){
    var net = fetch(e.request).then(function(r){
      if (r && r.ok && (r.type === 'basic' || (isCDN && r.type === 'opaque'))) {
        var cl = r.clone();
        caches.open(isCDN ? CACHE + '-cdn' : CACHE).then(function(c){ c.put(e.request, cl); });
      }
      return r;
    }).catch(function(){ return m; });
    if (m) { net.catch(function(){}); return m; }
    return net;
  }));
});

self.addEventListener('message', e => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
  if (e.data && e.data.type === 'GET_VERSION') {
    if (e.source) { try { e.source.postMessage({ type: 'VERSION', version: VERSION_LABEL }); } catch(_) {} }
  }
});
