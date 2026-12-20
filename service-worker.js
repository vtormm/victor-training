const V='vm-v52',CORE=['./','index.html','style.css?v=69','app.js?v=69','config.js','supabase.js?v=69','manifest.json','icon.svg'],EXTRA=['poses.js?v=69','icon-192.png','icon-512.png','sil-chico.jpg','sil-chica.jpg','foto-entreno-1.jpg','foto-entreno-2.jpg','foto-entreno-3.jpg','foto-entreno-4.jpg','foto-entreno-5.jpg','foto-descanso.jpg','foto-descanso-2.jpg','foto-descanso-3.jpg'];
// v69: precache resiliente. Antes addAll() era atómico: si un solo archivo
// (p.ej. poses.js o una foto) fallaba en el móvil, la instalación entera se
// rechazaba y el service worker nuevo nunca activaba -> la app se quedaba en
// la versión vieja aunque se reabriera. Ahora cada archivo va por su cuenta.
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(async c=>{await Promise.allSettled(CORE.concat(EXTRA).map(u=>c.add(u)));await self.skipWaiting();}))});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
if(u.pathname.endsWith('/version.json'))return; // nunca cachear el chequeo de versión
e.respondWith(fetch(e.request,{cache:'no-store'}).then(r=>{if(r.ok){const c=r.clone();caches.open(V).then(x=>x.put(e.request,c))}return r}).catch(()=>caches.match(e.request,{ignoreSearch:true})))});
