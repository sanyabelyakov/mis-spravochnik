var CACHE='mis-pwa-v97';
var ASSETS=['./','./index.html'];
var XLSX_URLS=[
  'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js',
  'https://unpkg.com/xlsx@0.18.5/dist/xlsx.full.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'
];
function isXlsxUrl(u){return XLSX_URLS.indexOf(u)>=0;}
self.addEventListener('install',function(e){
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(function(c){
    return c.addAll(ASSETS).catch(function(){}).then(function(){
      return fetch(XLSX_URLS[0],{mode:'no-cors'}).then(function(r){
        if(r&&r.type==='opaque')return c.put(XLSX_URLS[0],r);
      }).catch(function(){});
    });
  }));
});
self.addEventListener('activate',function(e){
  e.waitUntil(caches.keys().then(function(ks){
    return Promise.all(ks.map(function(k){return k===CACHE?null:caches.delete(k);}));
  }).then(function(){return self.clients.claim();}));
});
self.addEventListener('message',function(e){
  if(e.data==='SKIP_WAITING')self.skipWaiting();
});
self.addEventListener('fetch',function(e){
  var req=e.request;
  if(req.method!=='GET')return;
  var url=new URL(req.url);
  if(url.origin===location.origin&&url.search.indexOf('mischk=')>=0)return;
  /* Главная страница: отвечаем из кэша мгновенно, сеть проверяем в фоне */
  if(req.mode==='navigate'||url.pathname.slice(-10)==='index.html'){
    var upd=fetch(req).then(function(r){
      if(r&&r.ok){var cp=r.clone();caches.open(CACHE).then(function(c){c.put('./index.html',cp);});}
      return r;
    }).catch(function(){});
    e.respondWith(caches.open(CACHE).then(function(c){return c.match('./index.html');}).then(function(hit){
      if(hit)return hit;
      return upd.then(function(r){if(r)return r;throw 0;});
    }).catch(function(){return upd;}));
    return;
  }
  /* Библиотека XLSX с CDN: из кэша, обновление в фоне */
  if(url.origin!==location.origin&&isXlsxUrl(url.href)){
    e.respondWith(caches.match(req).then(function(hit){
      var net=fetch(req).then(function(r){
        if(r&&r.type!=='error'){var cp=r.clone();caches.open(CACHE).then(function(c){c.put(req,cp);});}
        return r;
      }).catch(function(){});
      return hit||net.then(function(r){if(r)return r;throw 0;});
    }));
    return;
  }
  if(url.origin!==location.origin)return;
  e.respondWith(caches.match(req).then(function(hit){
    if(hit)return hit;
    return fetch(req).then(function(r){
      if(r.ok){var cp=r.clone();caches.open(CACHE).then(function(c){c.put(req,cp);});}
      return r;
    });
  }));
});
