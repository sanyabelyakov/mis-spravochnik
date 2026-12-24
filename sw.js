const CACHE='mis-pwa-v118';
const CDN=['https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js','https://unpkg.com/xlsx@0.18.5/dist/xlsx.full.min.js','https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'];
self.addEventListener('install',e=>{e.waitUntil(Promise.all([caches.open(CACHE).then(c=>c.addAll(['./','./index.html','./manifest.json']).catch(function(){})),caches.open(CACHE+'-cdn').then(c=>Promise.all(CDN.map(u=>c.add(u).catch(function(){}))))]).then(function(){return self.skipWaiting();}))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(function(ks){return Promise.all(ks.filter(function(k){return k!==CACHE&&k!==CACHE+'-cdn';}).map(function(k){return caches.delete(k);}));}).then(function(){return self.clients.claim();}))});
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  var u=e.request.url;
  if(/\/sw\.js(\?|$)/.test(u))return;
  var isCDN=/^https:\/\/(cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com)\//.test(u);
  e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(function(m){
    var net=fetch(e.request).then(function(r){
      if(r&&(r.type==='opaque'||(r.type==='basic'&&r.ok))){
        var cl=r.clone();
        caches.open(isCDN?CACHE+'-cdn':CACHE).then(function(c){c.put(e.request,cl);});
      }
      return r;
    }).catch(function(){return m;});
    if(m)return m;
    return net;
  }));
});
self.addEventListener('message',e=>{if(e.data&&e.data.type==='SKIP_WAITING')self.skipWaiting();});
