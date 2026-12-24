const CACHE='mis-pwa-v124';
const CDN=['https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js','https://unpkg.com/xlsx@0.18.5/dist/xlsx.full.min.js','https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'];
self.addEventListener('install',e=>{e.waitUntil(Promise.all([
  caches.open(CACHE).then(c=>Promise.all(['./manifest.json'].map(u=>c.add(u).catch(function(){}))).then(()=>c.add('./index.html?mischk='+Date.now()).catch(function(){}))),
  caches.open(CACHE+'-cdn').then(c=>Promise.all(CDN.map(u=>c.add(u).catch(function(){}))))
]).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE&&k!==CACHE+'-cdn').map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  if(/sw\.js/.test(e.request.url))return;
  var isCDN=/^https:\/\/(cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com)\//.test(e.request.url);
  if(e.request.mode==='navigate'){
    e.respondWith(caches.match('./index.html',{ignoreSearch:true}).then(function(m){
      if(m)return m;
      return fetch(e.request);
    }));
    return;
  }
  e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(function(m){
    var net=fetch(e.request).then(function(r){
      if(r&&r.ok&&(r.type==='basic'||(isCDN&&r.type==='opaque'))){
        var cl=r.clone();caches.open(isCDN?CACHE+'-cdn':CACHE).then(function(c){c.put(e.request,cl);});
      }
      return r;
    }).catch(function(){return m;});
    if(m){net.catch(function(){});return m;}
    return net;
  }));
});
self.addEventListener('message',e=>{if(e.data&&e.data.type==='SKIP_WAITING')self.skipWaiting();});
