'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

const backend=fs.readFileSync('backend.js','utf8');
const ui=fs.readFileSync('reference-ui.js','utf8');
const apiReturnStart=backend.indexOf('return {rest,rpc,adEvent,searchInterest'),apiReturnEnd=backend.indexOf('};',apiReturnStart)+2;
assert.ok(apiReturnStart>=0&&apiReturnEnd>apiReturnStart,'backend API return is instrumentable');
const apiReturn=backend.slice(apiReturnStart,apiReturnEnd);
const instrumentedBackend=backend.replace(apiReturn,apiReturn.replace('return {','globalThis.__api={')+'globalThis.__requestCache=requestCache;return globalThis.__api;');
const adStart=ui.indexOf('window.nargisSmartAdList=async function');
const adEnd=ui.indexOf('window.nargisSmartAdCreative=',adStart);
assert.ok(adStart>=0&&adEnd>adStart,'smart ad list function exists');
const adSource=ui.slice(adStart,adEnd);

async function runAdList(timestamps){
 let now=timestamps[0],fetchCount=0;
 class FixedDate extends Date{constructor(...args){super(...(args.length?args:[now]));}static now(){return now;}}
 const session={access_token:'test-access',refresh_token:'test-refresh',expires_at:2000000000,user:{id:'resident-a'}};
 const local=new Map([['nargis-session-v2',JSON.stringify(session)]]);
 const window={addEventListener(){},dispatchEvent(){}};
 const context={window,Date:FixedDate,localStorage:{getItem:k=>local.get(k)||null,setItem:(k,v)=>local.set(k,v),removeItem:k=>local.delete(k)},
  sessionStorage:{getItem(){return null},setItem(){},removeItem(){}},URLSearchParams,AbortController,fetch:async(url,options)=>{fetchCount++;return {ok:true,status:200,text:async()=>'[]'};},
  setTimeout,clearTimeout,AbortSignal,console};
 vm.runInNewContext(instrumentedBackend,context);
 const api=context.__api;
 vm.runInNewContext(adSource,{window,api,Date:FixedDate});
 for(const timestamp of timestamps){now=timestamp;await window.nargisSmartAdList(['A01','A02','A03']);}
 return {fetchCount,cacheSize:context.__requestCache.size,cacheKeys:[...context.__requestCache.keys()]};
}

test('two equivalent smart-ad catalogue reads reuse the real backend GET cache',async()=>{
 const result=await runAdList([1700000000123,1700000009876]);
 assert.equal(result.fetchCount,1,'same 10-second query window should issue one catalogue fetch');
 assert.equal(result.cacheSize,1,'equivalent catalogue reads should occupy one request-cache entry');
});

test('smart-ad catalogue query timestamp is stable within a 10-second window',async()=>{
 const result=await runAdList([1700000000123,1700000009876]);
 assert.equal(result.cacheKeys.length,1);
 assert.match(result.cacheKeys[0],/starts_at=lte\.[^&]+/);
});
