'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const dist=path.resolve('dist');
let upgraded=false;
const oldWorker="const CACHE='nargis-shell-old-test';self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.add('/'))));self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));self.addEventListener('fetch',e=>{if(e.request.mode==='navigate')e.respondWith(caches.open(CACHE).then(c=>c.match('/')));});";
const oldPage='<!doctype html><meta charset="utf-8"><h1 id="old-auth">Old email login</h1><script>navigator.serviceWorker.register("/sw.js");</script>';
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.webmanifest':'application/manifest+json'};
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://localhost');
 if(!upgraded){
  res.setHeader('Content-Type',u.pathname==='/sw.js'?'text/javascript':'text/html');res.setHeader('Cache-Control','no-store');res.end(u.pathname==='/sw.js'?oldWorker:oldPage);return;
 }
 const p=path.resolve(dist,'.'+(u.pathname==='/'?'/index.html':u.pathname));
 if(!p.startsWith(dist+path.sep)||!fs.existsSync(p)||!fs.statSync(p).isFile()){res.writeHead(404);res.end();return;}
 res.setHeader('Content-Type',types[path.extname(p)]||'application/octet-stream');res.setHeader('Cache-Control','no-store');fs.createReadStream(p).pipe(res);
});
(async()=>{
 let browser;
 try{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch();const ctx=await browser.newContext({serviceWorkers:'allow'});
  await ctx.route('**/*',route=>route.request().url().startsWith(base+'/')?route.continue():route.abort());
  const page=await ctx.newPage();await page.goto(base+'/');await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await page.evaluate(()=>{localStorage.setItem('nargis-update-fixture','retained');sessionStorage.setItem('nargis-update-fixture','same-tab');});
  assert.equal(await page.locator('#old-auth').count(),1);
  upgraded=true;
  await page.evaluate(async()=>{window.nargisUpgrade=new Promise(resolve=>navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true}));const r=await navigator.serviceWorker.getRegistration();await r.update();});
  await page.evaluate(()=>window.nargisUpgrade);
  assert.equal(await page.locator('#old-auth').count(),1,'worker must not force a reload of existing tab');
  const response=await page.reload({waitUntil:'domcontentloaded'});assert.ok(response.ok());assert.ok(response.fromServiceWorker());
  assert.equal(await page.locator('#old-auth').count(),0);
  assert.equal(await page.evaluate(()=>localStorage.getItem('nargis-update-fixture')),'retained');
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('nargis-update-fixture')),'same-tab');
  assert.ok((await page.evaluate(()=>caches.keys())).some(k=>k.startsWith('nargis-shell-react-v2-')));
  assert.ok(!(await page.evaluate(()=>caches.keys())).includes('nargis-shell-old-test'));
  console.log('PASS actual old service worker upgraded in same open tab; new shell on reload, session storage retained');
  const files=await page.evaluate(async()=>{const key=(await caches.keys()).find(k=>k.startsWith('nargis-shell-react-v2-'));return (await (await caches.open(key)).keys()).map(r=>new URL(r.url).pathname)});
  assert.ok(files.includes('/legacy-runtime.js'));
  assert.ok(!files.includes('/legacy-business.js')&&!files.includes('/legacy-control.js'),'resident eagerly caches role runtime');
  for(const source of ['/backend.js','/app.js','/reference-ui.js','/n13.js','/notices-v52.js'])assert.ok(!files.includes(source),'duplicate source '+source);
  const swSource=fs.readFileSync('dist/sw.js','utf8'),lazyPaths=JSON.parse(swSource.match(/const LAZY_CHUNKS=(\[[^;]*\]);/)[1]).map(x=>x.replace(/^\./,''));
  assert.ok(lazyPaths.length>=5);
  for(const chunk of lazyPaths)assert.ok(!files.includes(chunk),'lazy chunk eagerly cached '+chunk);
  const used=lazyPaths[0];assert.equal(await page.evaluate(async p=>(await fetch(p)).ok,used),true);
  assert.equal(await page.evaluate(async p=>!!(await caches.match(p)),used),true);
  await ctx.setOffline(true);
  assert.equal(await page.evaluate(async p=>(await fetch(p)).ok,used),true);
  console.log('PASS V6 no eager lazy-chunk cache; used versioned chunk retained offline');
  const offline=await page.reload({waitUntil:'domcontentloaded'});assert.ok(offline.ok()&&offline.fromServiceWorker());
  const runtime=await page.evaluate(async()=>{const href=document.querySelector('link[rel="preload"][as="script"][href*="legacy-runtime.js"]').href;const r=await fetch(href);return {ok:r.ok,content:(await r.text()).includes('nargisRelevantV52')}});
  assert.deepEqual(runtime,{ok:true,content:true});
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('nargis-update-fixture')),'same-tab');
  console.log('PASS V5.3 reduced shell cache, offline reload and bundled runtime retained; cached entries='+files.length);

 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
