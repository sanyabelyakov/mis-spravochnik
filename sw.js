var CACHE='mis-pwa-v103';
var ASSETS=['./','./index.html'];
self.addEventListener('install',function(e){
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(function(c){return c.addAll(ASSETS);}).catch(function(){}));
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
  if(url.origin!==location.origin)return;
  if(url.search.indexOf('mischk=')>=0)return;
  if(req.mode==='navigate'||url.pathname.slice(-10)==='index.html'){
    e.respondWith(caches.match('./index.html').then(function(hit){
      var net=fetch(req).then(function(r){
        if(r&&r.ok){var cp=r.clone();caches.open(CACHE).then(function(c){c.put('./index.html',cp);});}
        return r;
      }).catch(function(){return hit;});
      if(hit){e.waitUntil(net.catch(function(){}));return hit;}
      return net;
    }));
    return;
  }
  e.respondWith(caches.match(req).then(function(hit){
    if(hit)return hit;
    return fetch(req).then(function(r){
      if(r.ok){var cp=r.clone();caches.open(CACHE).then(function(c){c.put(req,cp);});}
      return r;
    });
  }));
});
