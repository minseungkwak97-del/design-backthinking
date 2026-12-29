// 앱 껍데기는 기기에 저장해 두고 바로 연다(느린 와이파이에서도 기다리지 않게). 고칠 때마다 C를 올리면 새 버전을 통째로 받는다.
const C="bt-v14";
const FILES=["./","index.html","style.css","wall.js","app.js","manifest.json","icon-192.png","paper.webp"];
self.addEventListener("install",e=>{self.skipWaiting();e.waitUntil(caches.open(C).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:"reload"})))));});
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith("bt-")&&k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",e=>{
  if(e.request.method!=="GET"||!e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(caches.open(C).then(c=>c.match(e.request,{ignoreSearch:true})).then(r=>r||fetch(e.request)));
});
