const CACHE='nargis-shell-react-vite-v3';
const ROOT=new URL('./',self.location.href);
const runtimeHost=ROOT.hostname;
const runtimeRole=runtimeHost==='nargis-business.pages.dev'||runtimeHost.endsWith('.nargis-business.pages.dev')?'business':runtimeHost==='nargis-admin.pages.dev'||runtimeHost.endsWith('.nargis-admin.pages.dev')?'control':'resident';
const ROLE_HTML=runtimeRole==='business'?'./business.html':runtimeRole==='control'?'./control.html':'./index.html';
const ROLE_MANIFEST=runtimeRole==='business'?'./business.webmanifest':runtimeRole==='control'?'./control.webmanifest':'./manifest.webmanifest';
const SHELL=[
 './',ROLE_HTML,
 './assets/brand/resident-install-v2-192.png','./assets/brand/resident-install-v2-512.png',
 './assets/brand/business-install-v2-192.png','./assets/brand/business-install-v2-512.png',
 './assets/brand/control-install-v2-192.png','./assets/brand/control-install-v2-512.png',
 './startup.js','./boot-mode.js','./legacy-runtime.js',
 './assets/hd/basket.webp','./assets/hd/offer.webp','./assets/hd/store.webp','./assets/hd/tools.webp',
 './assets/hd/bowl.webp','./assets/hd/coffee.webp','./assets/hd/request.webp','./assets/hd/news.webp','./assets/hd/used.webp',
 './assets/brand/resident-full.svg','./assets/brand/business-full.svg','./assets/brand/control-full.svg',
 './assets/visual-lock/category-basket.webp','./assets/visual-lock/category-offer.webp','./assets/visual-lock/category-store.webp',
 './assets/visual-lock/category-tools.webp','./assets/visual-lock/category-bowl.webp','./assets/visual-lock/category-coffee.webp',
 './assets/visual-lock/resident-logo.webp','./assets/visual-lock/business-symbol.webp','./assets/visual-lock/control-symbol.webp',
 './assets/visual-lock/hero-food.webp','./assets/editorial-hero-640.webp','./assets/editorial-merchant-640.webp',
 './icon.svg',ROLE_MANIFEST
];
// The generated legacy-runtime contains these source scripts; do not precache a second copy.
const ROLE_INITIAL={};
const ROLE_RUNTIME={};
const ACTIVE_ROLE_RUNTIME=ROLE_RUNTIME[runtimeRole]||null;
const ROLE_ASSETS=new Set(ACTIVE_ROLE_RUNTIME?[new URL(ACTIVE_ROLE_RUNTIME,ROOT).href]:[]);
const ACTIVE_ROLE_INITIAL=ROLE_INITIAL[runtimeRole]||[];
const ASSETS=new Set([...SHELL,...ACTIVE_ROLE_INITIAL,...(ACTIVE_ROLE_RUNTIME?[ACTIVE_ROLE_RUNTIME]:[])].map(p=>new URL(p,ROOT).href));
const LAZY_CHUNKS=[];
const LAZY_ASSETS=new Set(LAZY_CHUNKS.map(p=>new URL(p,ROOT).href));
// Higher-density editorial photos are fetched only when selected by srcset.
const HD_IMAGES=new Map(['hero','merchant'].map(n=>[new URL('./assets/editorial-'+n+'-960.webp',ROOT).href,new URL('./assets/editorial-'+n+'-640.webp',ROOT).href]));
// Install the complete release before activation. An updated worker may take control of old tabs; it never forces them to navigate.
self.addEventListener('install',e=>e.waitUntil((async()=>{
 try{const c=await caches.open(CACHE);await c.addAll([...SHELL,...ACTIVE_ROLE_INITIAL,...(ACTIVE_ROLE_RUNTIME?[ACTIVE_ROLE_RUNTIME]:[])].map(p=>new Request(new URL(p,ROOT).href,{cache:'reload'})));await self.skipWaiting();}
 catch(error){console.error('[NARGIS] service worker install failed',error);throw error;}
})()));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('nargis-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
// Read only this version's static shell. Never cache API responses or private data.
async function shellResponse(key,request){try{const c=await caches.open(CACHE);const hit=await c.match(key);if(hit)return hit;}catch{}return fetch(request);}
// Keep the HTML and its assets on the same installed release until the next worker activates.
// A cached response followed through a Pages redirect cannot be returned directly to a manual navigation request.
function navigationCacheHit(hit){if(!hit)return null;if(hit.redirected)return new Response(hit.body,{status:hit.status,statusText:hit.statusText,headers:hit.headers});return hit;}
async function navigationResponse(key,request){
 // Prefer the current Pages HTML. A failed worker update must never pin users to an
 // old cached entry document whose hashed Vite chunks have already been removed.
 let c;try{c=await caches.open(CACHE);}catch{}
 try{
  const response=await fetch(request,{cache:'no-store'});
  if(response.ok){
   if(c)try{
    const cacheable=response.redirected
      ?new Response(response.clone().body,{status:response.status,statusText:response.statusText,headers:response.headers})
      :response.clone();
    await c.put(key,cacheable);
   }catch{}
   return response;
  }
  if(response.status>=500&&c){const hit=navigationCacheHit(await c.match(key));if(hit)return hit;}
  return response;
 }catch{
  if(c)try{const hit=navigationCacheHit(await c.match(key));if(hit)return hit;}catch{}
  return new Response('<!doctype html><html lang=ar dir=rtl><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>النرجس</title><h1>أنت غير متصل</h1><p>تعذر الاتصال. تحقق من الإنترنت ثم حاول مرة أخرى.</p></html>',{status:503,headers:{'Content-Type':'text/html; charset=utf-8'}});
 }
}
async function hdImageResponse(request,fallback){const c=await caches.open(CACHE);const cached=await c.match(request);if(cached)return cached;try{const response=await fetch(request);if(response.ok){try{await c.put(request,response.clone());}catch{}return response;}return await c.match(fallback)||response;}catch(error){const offline=await c.match(fallback);if(offline)return offline;throw error;}}
// Cache only versioned, build-generated JavaScript chunks after their first actual use.
async function lazyChunkResponse(request){const c=await caches.open(CACHE);const hit=await c.match(request);if(hit)return hit;const response=await fetch(request);if(response.ok&&!response.redirected&&/(?:java|ecma)script/i.test(response.headers.get('content-type')||'')){try{await c.put(request,response.clone());}catch{}}return response;}
self.addEventListener('fetch',e=>{const req=e.request,u=new URL(req.url);if(req.method!=='GET'||u.origin!==ROOT.origin)return;
 if(req.mode==='navigate'){const pages=['index.html','business.html','control.html'].map(p=>new URL(p,ROOT));const target=u.pathname===ROOT.pathname?ROOT:pages.find(p=>p.pathname===u.pathname||p.pathname.replace(/\.html$/,'')===u.pathname);if(target)e.respondWith(navigationResponse(target.href,req));return;}
 if(HD_IMAGES.has(u.href)){e.respondWith(hdImageResponse(req,HD_IMAGES.get(u.href)));return;}
 if(LAZY_ASSETS.has(u.href)||ROLE_ASSETS.has(u.href)){e.respondWith(lazyChunkResponse(req));return;}
 if(ASSETS.has(u.href))e.respondWith(shellResponse(req,req));
});

// External web-push receiver. Server delivery is independent of the in-app inbox.
self.addEventListener('push',event=>{event.waitUntil((async()=>{
 let data;try{data=event.data?.json()}catch{return}if(!data||typeof data.title!=='string'||typeof data.body!=='string')return;
 const role=(self.location.hostname==='nargis-business.pages.dev'||self.location.hostname.endsWith('.nargis-business.pages.dev'))?'business':(self.location.hostname==='nargis-admin.pages.dev'||self.location.hostname.endsWith('.nargis-admin.pages.dev'))?'control':'resident';
 const allowed=role==='business'?['#notices','#mine','#growth']:role==='control'?['#notices','#admin-center']:['#notices','#home','#offers-ui'];
 const destination=safeNoticeDestination(data.destination,role);
 await self.registration.showNotification(data.title.slice(0,80),{body:data.body.slice(0,240),icon:new URL('assets/brand/'+role+'-install-v2-192.png',ROOT).href,tag:typeof data.id==='string'?data.id.slice(0,80):undefined,silent:data.sound===false,...(typeof data.image==='string'&&/^https:\/\/tvjghotcgsdzafnkeudn\.supabase\.co\/storage\/v1\/object\/public\/nargis-notice-images-v2\/[0-9a-f-]{36}\.(jpg|png|webp)$/.test(data.image)?{image:data.image}:{}),data:{destination,id:data.id}});
})())});
// Open the canonical role origin, not a .html alias that Pages may redirect.
// Navigation can return a different WindowClient, null, or reject on Android.
function safeNoticeDestination(destination,role){
 const allowed=role==='business'?['#notices','#mine','#growth']:role==='control'?['#notices','#admin-center']:['#notices','#home','#offers-ui'];
 if(allowed.includes(destination))return destination;
 if(typeof destination==='string'&&role==='resident'&&/^#(?:listing\/(?:offer|product)|store|post)\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(destination))return destination;
 return '#notices';
}
function notificationTarget(data){
 const allowed=runtimeRole==='business'?['#notices','#mine','#growth']:runtimeRole==='control'?['#notices','#admin-center']:['#notices','#home','#offers-ui'];
 const target=new URL(ROOT.href);
 target.hash=safeNoticeDestination(data?.destination,runtimeRole);
 const id=data?.id;if(typeof id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))target.searchParams.set('notice',id);
 return target;
}
async function openNotification(data){
 const target=notificationTarget(data);
 let windows=[];try{windows=await self.clients.matchAll({type:'window',includeUncontrolled:true})}catch{}
 const sameOrigin=windows.filter(c=>{try{return new URL(c.url).origin===ROOT.origin}catch{return false}});
 // Prefer the exact target, then a visible app window. Never focus another role's origin.
 sameOrigin.sort((a,b)=>Number(b.url===target.href)-Number(a.url===target.href)||Number(b.visibilityState==='visible')-Number(a.visibilityState==='visible'));
 for(const client of sameOrigin){
  try{
   const next=client.url===target.href?client:await client.navigate(target.href);
   if(!next)continue;
   // Navigate may resolve to a new client; focus that actual result.
   await next.focus();
   // A ready app can consume the explicit notice even when Android reuses its window.
   try{next.postMessage({type:'NARGIS_OPEN_NOTICE',destination:target.hash,id:target.searchParams.get('notice')||''})}catch{}
   return;
  }catch{/* try a different same-origin window, then open a fresh one */}
 }
 try{const opened=await self.clients.openWindow(target.href);if(opened)try{await opened.focus()}catch{}}catch{/* browser may reject; notification is still present in the inbox */}
}
self.addEventListener('notificationclick',event=>{event.notification.close();event.waitUntil(openNotification(event.notification.data))});
