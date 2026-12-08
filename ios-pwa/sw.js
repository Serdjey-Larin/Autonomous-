// Versioned assets and network-first updates prevent old app code from staying in iOS/Chrome caches.
const CACHE='larin-gsm-ios-v0523';
const ASSETS=['./','./index.html','./styles.css?v=0523','./app.js?v=0523','./protocol.mjs','./status-freshness.mjs','./fonts/Exo2-Medium.ttf','./fonts/Exo2-Bold.ttf','./fonts/Exo2-BoldItalic.ttf','./fonts/Exo2-ExtraBoldItalic.ttf','./manifest.webmanifest','./larin-cold-logo.png','./icon-192.png','./icon-512.png','./SHORTCUTS_SETUP.html','./setup.html','./receive-status.html','./setup-config.json','./version.json'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(x=>x.startsWith('larin-gsm-ios-')&&x!==CACHE).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
 const req=event.request,u=new URL(req.url);
 if(req.method!=='GET'||u.origin!==self.location.origin)return;
 const fresh=req.mode==='navigate'||/\/(?:index\.html|app\.js|styles\.css|sw\.js|version\.json)$/.test(u.pathname);
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE);
  if(fresh){
   try{
    const response=await fetch(req);
    if(response.ok)cache.put(req,response.clone()).catch(()=>{});
    return response;
   }catch(_){
    return (await caches.match(req))||(req.mode==='navigate'?await caches.match('./index.html'):undefined)||Response.error();
   }
  }
  const cached=await caches.match(req);
  if(cached)return cached;
  try{
   const response=await fetch(req);
   if(response.ok)cache.put(req,response.clone()).catch(()=>{});
   return response;
  }catch(_){return Response.error();}
 })());
});
