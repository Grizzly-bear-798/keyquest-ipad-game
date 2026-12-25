const CACHE='keyquest-flight-__RELEASE__';
const assets=/*PRECACHE*/[];
const root=self.registration.scope;

self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(CACHE);
    await cache.addAll(assets.map(name=>new Request(new URL(name,root),{cache:'reload'})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    const keys=await caches.keys();
    await Promise.all(keys.filter(key=>key!==CACHE&&(/^keyquest-v[1-5]$/.test(key)||key.startsWith('keyquest-flight-'))).map(key=>caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET'||!request.url.startsWith(root))return;
  const path=request.url.slice(root.length).split('?')[0];
  const file=path===''?'index.html':path;
  if(!assets.includes(file))return;
  event.respondWith((async()=>{
    const store=await caches.open(CACHE);
    const cached=await store.match(new URL(file,root).href);
    return cached||fetch(request);
  })());
});
