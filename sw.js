const cacheName = "eclat-lettres-v6-gif-halos";
const assets = ["./","./index.html","./style.css","./app.js","./crepitement.js","./grand-spectacle.js","./lettres.js","./icon.svg","./manifest.webmanifest"];
self.addEventListener("install",event=>event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(assets))));
self.addEventListener("activate",event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith("eclat-lettres-")&&key!==cacheName).map(key=>caches.delete(key))))));
self.addEventListener("fetch",event=>{
  if (event.request.method!=="GET" || !assets.some(path=>new URL(path,self.registration.scope).href===event.request.url)) return;
  event.respondWith(fetch(event.request).then(response=>{
    if (response.ok) {
      const copy=response.clone();
      event.waitUntil(caches.open(cacheName).then(cache=>cache.put(event.request,copy)));
    }
    return response;
  }).catch(()=>caches.match(event.request)));
});
