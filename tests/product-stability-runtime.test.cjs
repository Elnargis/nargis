const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const config=fs.readFileSync('vite.config.js','utf8');
test('development and build share one runtime generator, development requires staging and disables service workers',()=>{
 assert.match(config,/function legacyRuntime\(readLegacy\)/);
 assert.match(config,/configureServer\(server\)/);
 assert.match(config,/if\(!staging\)throw Error\('Development requires explicit isolated staging configuration/);
 assert.match(config,/if\(!building\)return;/);
 assert.match(config,/Cache-Control','no-store'/);
 assert.match(fs.readFileSync('app.js','utf8'),/!window\.nargisDevRuntime&&'serviceWorker'/);
});
test('installed service worker serves matching cached HTML for all three roles and falls back to network on cache miss',async()=>{
 const handlers={},calls=[];
 const cache=new Map();
 const context={URL,Response,Request,self:{location:{href:'https://example.invalid/sw.js'},addEventListener:(event,fn)=>handlers[event]=fn},caches:{open:async()=>({match:async key=>cache.get(key)})},fetch:async request=>{calls.push(request.url);return {ok:true,version:'network'}}};
 vm.runInNewContext(fs.readFileSync('sw.js','utf8'),context);
 const navigate=async path=>{let response;handlers.fetch({request:{url:'https://example.invalid/'+path,method:'GET',mode:'navigate'},respondWith:p=>response=p});return await response};
 for(const page of ['index.html','business.html','control.html']){
  cache.set('https://example.invalid/'+page,{version:page});
  assert.equal((await navigate(page)).version,page);
 }
 assert.equal((await navigate('business')).version,'business.html');
 cache.set('https://example.invalid/',{version:'root'});
 assert.equal((await navigate('')).version,'root');
 assert.equal((await navigate('?utm_source=chatgpt.com')).version,'root');
 assert.equal(calls.length,0);
 cache.clear();assert.equal((await navigate('control.html')).version,'network');
 assert.equal(calls.length,1);
 assert.equal(await navigate('api/private'),undefined);
});
