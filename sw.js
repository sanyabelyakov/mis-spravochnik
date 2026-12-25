const CACHE='mis-pwa-v133';
const CDN=['https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js','https://unpkg.com/xlsx@0.18.5/dist/xlsx.full.min.js','https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'];
function url(rel){try{return new URL(rel,self.registration.scope).href;}catch(e){return rel;}}
self.addEventListener('install',e=>{e.waitUntil(Promise.all([
  caches.open(CACHE).then(c=>Promise.all([
    c.add(url('./manifest.json')).catch(function(){}),
    c.add(url('./index.html')).catch(function(){})
  ])),
  caches.open(CACHE+'-cdn').then(c=>Promise.all(CDN.map(u=>c.add(u).catch(function(){}))))
]).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE&&k!==CACHE+'-cdn').map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  if(/sw\.js(\?|$)/.test(e.request.url))return;
  var isCDN=/^https:\/\/(cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com)\//.test(e.request.url);
  if(e.request.mode==='navigate'){
    e.respondWith(
      fetch(e.request).then(function(r){
        if(r&&r.ok){
          var cl=r.clone();
          caches.open(CACHE).then(function(c){c.put(url('./index.html'),cl);});
        }
        return r;
      }).catch(function(){
        return caches.match(url('./index.html')).then(function(m){
          if(m&&m.ok)return m;
          return Response.error();
        });
      })
    );
    return;
  }
  e.respondWith(
    caches.match(e.request,{ignoreSearch:true}).then(function(m){
      var net=fetch(e.request).then(function(r){
        if(r&&r.ok&&(r.type==='basic'||(isCDN&&r.type==='opaque'))){
          var cl=r.clone();
          caches.open(isCDN?CACHE+'-cdn':CACHE).then(function(c){c.put(e.request,cl);});
        }
        return r;
      }).catch(function(){return m||Response.error();});
      if(m){net.catch(function(){});return m;}
      return net;
    })
  );
});
self.addEventListener('message',e=>{if(e.data&&e.data.type==='SKIP_WAITING')self.skipWaiting();});
