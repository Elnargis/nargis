const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync('sw.js','utf8');
function worker(hit,network){
 const handlers={},keys=[],writes=[];
 const store={match:async key=>{keys.push(String(key));return hit;},put:async(key,response)=>writes.push({key:String(key),response})};
 const ctx=vm.createContext({URL,Request,Response,caches:{open:async()=>store},fetch:network,self:{location:{href:'https://elnargis.pages.dev/sw.js'},addEventListener:(name,fn)=>handlers[name]=fn}});
 vm.runInContext(source,ctx);return {handlers,keys,writes};
}
async function navigate(worker,path){
 let pending;worker.handlers.fetch({request:{method:'GET',url:'https://elnargis.pages.dev'+path,mode:'navigate',redirect:'manual'},respondWith:p=>pending=p});
 assert.ok(pending);return pending;
}
test('root navigation prefers fresh network HTML and updates the shell cache',async()=>{
 const w=worker(new Response('stale-root'),async()=>new Response('fresh-root'));
 const response=await navigate(w,'/?utm_source=chatgpt.com');
 assert.equal(await response.text(),'fresh-root');
 assert.deepEqual(w.keys,[]);
 assert.equal(w.writes.length,1);
 assert.equal(w.writes[0].key,'https://elnargis.pages.dev/');
});
test('offline navigation reconstructs cached redirects for manual navigation',async()=>{
 const cached={redirected:true,body:new Response('role page').body,status:200,statusText:'OK',headers:new Headers({'content-type':'text/html'})};
 const w=worker(cached,()=>{throw Error('offline')});
 const response=await navigate(w,'/index.html?utm_source=chatgpt.com');
 assert.equal(response.redirected,false);assert.equal(response.headers.get('content-type'),'text/html');assert.equal(await response.text(),'role page');
 assert.deepEqual(w.keys,['https://elnargis.pages.dev/index.html']);
});
test('manual network redirect is returned instead of false offline page',async()=>{
 const redirect={type:'opaqueredirect',ok:false,status:0};
 const w=worker(null,async()=>redirect);
 assert.equal(await navigate(w,'/business.html'),redirect);
});
