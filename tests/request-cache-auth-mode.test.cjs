'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync('backend.js','utf8');
const apiReturnStart=source.indexOf('return {rest,rpc,adEvent,searchInterest'),apiReturnEnd=source.indexOf('};',apiReturnStart)+2;
assert.ok(apiReturnStart>=0&&apiReturnEnd>apiReturnStart,'backend API return exists');
const apiReturn=source.slice(apiReturnStart,apiReturnEnd);
const instrumented=source.replace(apiReturn,apiReturn.replace('return {','globalThis.__api={')+'globalThis.__inflight=requestInflight;return globalThis.__api;');
function makeClient(fetch){
 const session={access_token:'token-user-a',refresh_token:'refresh-user-a',expires_at:2000000000,user:{id:'user-a'}};
 const map=new Map([['nargis-session-v2',JSON.stringify(session)]]);
 const context={window:{addEventListener(){},dispatchEvent(){}},URLSearchParams,Date,AbortSignal,setTimeout,clearTimeout,fetch,
  localStorage:{getItem:k=>map.get(k)||null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)},
  sessionStorage:{getItem(){return null},setItem(){},removeItem(){}}};
 vm.runInNewContext(instrumented,context);return {api:context.__api,inflight:context.__inflight};
}
const params={select:'id,status',limit:'6'};
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const response=data=>({ok:true,status:200,text:async()=>JSON.stringify(data)});

test('a tokenless public GET cannot satisfy the authenticated request for the same identity and URL',async()=>{
 let calls=0;
 const {api}=makeClient(async(_url,options)=>{calls++;return response([{id:options.headers.Authorization?'authenticated-only':'public-only'}]);});
 const publicRows=await api.rest('businesses',params,{public:true});
 const authenticatedRows=await api.rest('businesses',params);
 assert.equal(publicRows[0].id,'public-only');
 assert.equal(authenticatedRows[0].id,'authenticated-only');
 assert.equal(calls,2);
});

test('public and authenticated concurrent GETs do not share one in-flight fetch',async()=>{
 let calls=0,resolve=[];
 const {api}=makeClient((_url,options)=>{calls++;return new Promise(done=>resolve.push(()=>done(response([{id:options.headers.Authorization?'authenticated-only':'public-only'}]))));});
 const publicRead=api.rest('businesses',params,{public:true});
 await tick();
 const authenticatedRead=api.rest('businesses',params);
 await tick();
 assert.equal(calls,2,'authorization modes must have separate in-flight keys');
 resolve[0]();resolve[1]();
 const [publicRows,authenticatedRows]=await Promise.all([publicRead,authenticatedRead]);
 assert.equal(publicRows[0].id,'public-only');
 assert.equal(authenticatedRows[0].id,'authenticated-only');
});

test('fetch requests always bypass the browser HTTP cache across authorization changes',()=>{
 assert.match(source,/cache:'no-store'/);
 assert.doesNotMatch(source,/cache:cacheTtl\\?'default':'no-store'/);
});
