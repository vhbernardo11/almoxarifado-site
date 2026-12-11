const CACHE='esf06-field-v42-5-shell-v1';
const ASSETS=['./index.html','./style.css?v=42.5','./offline.css?v=42.5','./offline.js?v=42.5','./app.js?v=42.5'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('esf06-field-v42-5-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;const u=new URL(e.request.url),scope=new URL(self.registration.scope);if(u.origin!==scope.origin||!u.pathname.startsWith(scope.pathname))return;
if(e.request.mode==='navigate'){e.respondWith(fetch(new Request(new URL('./index.html',scope),{cache:'no-store'})).catch(()=>caches.match(new URL('./index.html',scope))));return}
if(!ASSETS.some(p=>new URL(p,scope).href===u.href))return;
e.respondWith(fetch(e.request,{cache:'no-store'}).catch(()=>caches.match(e.request)))});
