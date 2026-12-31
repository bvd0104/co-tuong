// Giữ bản chơi được khi mất mạng. Danh sách file lấy từ index.html nên tăng ?v= ở đó là đủ, không phải sửa file này.
const CACHE='co-tuong-1',FONTS=['fonts.googleapis.com','fonts.gstatic.com'];
const matches=(text,pattern)=>[...text.matchAll(pattern)].map(m=>m[1]);

self.addEventListener('install',event=>{
  self.skipWaiting();
  event.waitUntil((async()=>{
    const cache=await caches.open(CACHE),page=await fetch('./',{cache:'no-cache'});if(!page.ok)throw Error('Không tải được trang');
    const html=await page.clone().text();
    await cache.put('./',page);
    await cache.addAll(matches(html,/(?:src|href)="([^":#]+)"/g));
    // Phông chữ chỉ để đẹp: không tải được thì vẫn cài.
    const css=await (await cache.match(matches(html,/href="(style\.css[^"]*)"/g)[0])).text();
    await Promise.allSettled(matches(css,/@import url\('([^']+)'\)/g).map(async url=>{
      const sheet=await fetch(url);await cache.put(url,sheet.clone());
      await Promise.allSettled(matches(await sheet.text(),/url\((https:[^)]+)\)/g).map(font=>cache.add(font)));
    }));
  })());
});
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const name of await caches.keys())if(name!==CACHE&&name.startsWith('co-tuong-'))await caches.delete(name);
  await self.clients.claim();
})()));

// Trang luôn lấy bản mới nhất; mất mạng hoặc mạng quá chậm thì dùng bản đã giữ.
async function openPage(request){
  const cache=await caches.open(CACHE),saved=await cache.match('./');
  const online=fetch(request).then(async page=>{if(page.ok)await cache.put('./',page.clone());return page});
  if(!saved)return online;
  const slow=new Promise(done=>setTimeout(done,4000,saved));
  return Promise.race([online.catch(()=>saved),slow]);
}
// File có ?v= và phông chữ không đổi nội dung nên dùng bản đã giữ trước.
async function openFile(request){
  const cache=await caches.open(CACHE),saved=await cache.match(request,{ignoreVary:true});if(saved)return saved;
  const fresh=await fetch(request);
  if(fresh.ok){
    const {origin,pathname}=new URL(request.url);
    if(origin===location.origin)for(const old of await cache.keys())if(new URL(old.url).pathname===pathname)await cache.delete(old);
    await cache.put(request,fresh.clone());
  }
  return fresh;
}
self.addEventListener('fetch',event=>{
  const {request}=event,url=new URL(request.url);if(request.method!=='GET')return;
  if(request.mode==='navigate')event.respondWith(openPage(request));
  else if(url.origin===location.origin||FONTS.includes(url.hostname))event.respondWith(openFile(request));
});
