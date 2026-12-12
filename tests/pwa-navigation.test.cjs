const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync('sw.js','utf8');
function worker(hit,network){
 const handlers={},keys=[];
 const ctx=vm.createContext({URL,Request,Response,caches:{open:async()=>({match:async key=>{keys.push(String(key));return hit}})},fetch:network,self:{location:{href:'https://elnargis.pages.dev/sw.js'},addEventListener:(name,fn)=>handlers[name]=fn}});
 vm.runInContext(source,ctx);return {handlers,keys};
}
async function navigate(worker,path){
 let pending;worker.handlers.fetch({request:{method:'GET',url:'https://elnargis.pages.dev'+path,mode:'navigate',redirect:'manual'},respondWith:p=>pending=p});
 assert.ok(pending);return pending;
}
test('root navigation with tracking query uses cached non-redirected root',async()=>{
 const w=worker(new Response('root'),()=>{throw Error('offline')});
 const response=await navigate(w,'/?utm_source=chatgpt.com');
 assert.deepEqual(w.keys,['https://elnargis.pages.dev/']);assert.equal(await response.text(),'root');
});
test('followed static redirects are reconstructed for manual navigation',async()=>{
 const cached={redirected:true,body:new Response('role page').body,status:200,statusText:'OK',headers:new Headers({'content-type':'text/html'})};
 const w=worker(cached,()=>{throw Error('offline')});
 const response=await navigate(w,'/index.html?utm_source=chatgpt.com');
 assert.equal(response.redirected,false);assert.equal(response.headers.get('content-type'),'text/html');assert.equal(await response.text(),'role page');
});
test('manual network redirect is returned instead of false offline page',async()=>{
 const redirect={type:'opaqueredirect',ok:false};
 const w=worker(null,async()=>redirect);
 assert.equal(await navigate(w,'/business.html'),redirect);
});
