'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync('backend.js','utf8');
const apiReturnStart=source.indexOf('return {rest,rpc,adEvent,searchInterest'),apiReturnEnd=source.indexOf('};',apiReturnStart)+2;
assert.ok(apiReturnStart>=0&&apiReturnEnd>apiReturnStart,'backend API return exists');
const apiReturn=source.slice(apiReturnStart,apiReturnEnd);
const instrumented=source.replace(apiReturn,apiReturn.replace('return {','globalThis.__api={')+'globalThis.__cache=requestCache;return globalThis.__api;');
function makeClient(fetch,clock={value:1700000000000}){
 class FixedDate extends Date{constructor(...args){super(...(args.length?args:[clock.value]));}static now(){return clock.value;}}
 const session={access_token:'token-user-a',refresh_token:'refresh-user-a',expires_at:2000000000,user:{id:'user-a'}};
 const map=new Map([['nargis-session-v2',JSON.stringify(session)]]);
 const context={window:{addEventListener(){},dispatchEvent(){}},URLSearchParams,Date:FixedDate,AbortSignal,setTimeout,clearTimeout,fetch,
  localStorage:{getItem:k=>map.get(k)||null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)},
  sessionStorage:{getItem(){return null},setItem(){},removeItem(){}}};
 vm.runInNewContext(instrumented,context);return {api:context.__api,cache:context.__cache,clock};
}
const params={select:'id',limit:'6'};
const patchParams={id:'eq.aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'};
const ok=data=>({ok:true,status:200,text:async()=>JSON.stringify(data)});
const bad=(status,data)=>({ok:false,status,text:async()=>JSON.stringify(data)});
const tick=()=>new Promise(resolve=>setImmediate(resolve));

for(const [name,writeFailure] of [
 ['network failure',async()=>{throw new Error('simulated network interruption');}],
 ['malformed success body',async()=>({ok:true,status:200,text:async()=>'<not-json>'})]
]){
 test('failed write ('+name+') leaves old cached GET data available',async()=>{
  let reads=0;
  const {api,cache}=makeClient(async(_url,options)=>{
   if(options.method==='GET'){reads++;return ok([{id:'before-write'}]);}
   return writeFailure();
  });
  const first=await api.rest('businesses',params);
  assert.equal(first[0].id,'before-write');
  await assert.rejects(api.rest('businesses',patchParams,{method:'PATCH',body:{description:'وصف صحيح'}}),error=>name==='network failure'?error.code==='NARGIS_NETWORK':error.code==='NARGIS_BAD_RESPONSE');
  assert.equal(cache.size,1);
  const after=await api.rest('businesses',params);
  assert.equal(after[0].id,'before-write');
  assert.equal(reads,1,'GET was served from the pre-write cache');
 });
}

test('stale cached data is still served after a failed background refresh for more than 24 hours',async()=>{
 let reads=0;
 const clock={value:1700000000000};
 const {api}=makeClient(async(_url,options)=>{
  if(options.method==='GET'){
   reads++;
   if(reads===1)return ok([{id:'old-stale'}]);
   return bad(400,{message:'simulated refresh failure'});
  }
  return ok([]);
 },clock);
 const first=await api.rest('businesses',params);
 assert.equal(first[0].id,'old-stale');
 clock.value+=61000;
 const stale1=await api.rest('businesses',params);
 assert.equal(stale1[0].id,'old-stale');
 await tick();
 clock.value+=24*60*60*1000;
 const stale2=await api.rest('businesses',params);
 assert.equal(stale2[0].id,'old-stale');
 await tick();
 assert.equal(reads,3,'each stale read attempted another refresh but never stopped serving the old value');
});
