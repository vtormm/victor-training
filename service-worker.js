const V='vm-v48',A=['./','index.html','style.css?v=65','app.js?v=65','poses.js?v=65','config.js','supabase.js?v=65','icon.svg','icon-192.png','icon-512.png','sil-chico.jpg','sil-chica.jpg','manifest.json','foto-entreno-1.jpg','foto-entreno-2.jpg','foto-entreno-3.jpg','foto-entreno-4.jpg','foto-entreno-5.jpg','foto-descanso.jpg','foto-descanso-2.jpg','foto-descanso-3.jpg'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(V).then(c=>c.addAll(A)))});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
e.respondWith(fetch(e.request,{cache:'no-store'}).then(r=>{if(r.ok){const c=r.clone();caches.open(V).then(x=>x.put(e.request,c))}return r}).catch(()=>caches.match(e.request,{ignoreSearch:true})))});
