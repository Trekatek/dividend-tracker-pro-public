'use strict';
// Only the static application shell is cached. API requests and private responses never are.
const CACHE='dividend-pro-static-unified-v6';
const paths=['./','styles.css','manifest.webmanifest','icon.svg','icon-192.png','icon-512.png',...['app','assets','backup','calendar','concentration','finance','fund-profiles','import-ui','imports','localization','market','market-sanity','projection','schema','shared','state','sync-crypto','sync-envelope','ui-helpers','vault'].map(n=>'js/'+n+'.js')];
const root=new URL(self.registration.scope);
const urls=new Set(paths.map(p=>new URL(p,root).href));
const index=root.href;
function validAsset(response,url){
 if(!response.ok||response.redirected||response.url!==url)return false;
 const mime=response.headers.get('content-type')||'';
 if(url.endsWith('.js'))return /javascript|ecmascript/i.test(mime);
 if(url===index)return /text\/html/i.test(mime);
 if(url.endsWith('.css'))return /text\/css/i.test(mime);
 if(url.endsWith('.png'))return /image\/png/i.test(mime);
 if(url.endsWith('.svg'))return /image\/svg\+xml/i.test(mime);
 return /json/i.test(mime);
}
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 try{const results=await Promise.allSettled([...urls].map(async url=>{
 const response=await fetch(url,{cache:'reload',credentials:'same-origin',redirect:'follow'});
 if(!validAsset(response,url))throw Error('Invalid offline resource');
 if(url===index&&!(await response.clone().text()).includes('id="accountButton"'))throw Error('Invalid application shell');
 await cache.put(url,response);
 }));if(results.some(r=>r.status==='rejected'))throw Error('Incomplete offline shell');}catch(e){await caches.delete(CACHE);throw e}
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith('dividend-pro-static-')&&key!==CACHE)await caches.delete(key);
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const request=event.request,u=new URL(request.url);
 if(request.method!=='GET'||u.origin!==root.origin)return;
 const navigation=request.mode==='navigate'&&(u.pathname===root.pathname||u.pathname===new URL('index.html',root).pathname)&&!u.search;
 if(!navigation&&!urls.has(u.href))return;
 if(navigation){
 // Network first: never substitute the local shell for an HTTP denial or login redirect.
 event.respondWith((async()=>{try{const response=await fetch(request);if(response.ok&&!response.redirected&&response.url===index&&(await response.clone().text()).includes('id="accountButton"')){const cache=await caches.open(CACHE);return await cache.match(index)||response}return response}catch{const cache=await caches.open(CACHE);return await cache.match(index)||Response.error()}})());
 }else{
 // Use the coherent, versioned static module set. Never cache arbitrary requests.
 event.respondWith((async()=>{const cache=await caches.open(CACHE);return await cache.match(u.href)||fetch(request)})());
 }
});
