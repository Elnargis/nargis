'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

const backend=fs.readFileSync('backend.js','utf8');
const apiReturnStart=backend.indexOf('return {rest,rpc,adEvent,searchInterest'),apiReturnEnd=backend.indexOf('};',apiReturnStart)+2;
assert.ok(apiReturnStart>=0&&apiReturnEnd>apiReturnStart,'backend API return is available for behavioral harness');
const apiReturn=backend.slice(apiReturnStart,apiReturnEnd);
const instrumentedBackend=backend.replace(apiReturn,apiReturn.replace('return {','globalThis.__testApi={')+'globalThis.__requestCache=requestCache;globalThis.__requestInflight=requestInflight;return globalThis.__testApi;');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function response(status,data){return {ok:status>=200&&status<300,status,text:async()=>data==null?'':JSON.stringify(data)};}
function backendHarness(fetch,initialUser='user-a'){
 const session={access_token:'token-'+initialUser,refresh_token:'refresh-'+initialUser,expires_at:2000000000,user:{id:initialUser}};
 const storage=new Map([['nargis-session-v2',JSON.stringify(session)]]);
 const window={addEventListener(){},dispatchEvent(){}};
 const context={window,URLSearchParams,Date,AbortSignal,AbortController,setTimeout,clearTimeout,fetch,
  localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
  sessionStorage:{getItem(){return null},setItem(){},removeItem(){}},console};
 vm.runInNewContext(instrumentedBackend,context);
 return {api:context.__testApi,cache:context.__requestCache,inflight:context.__requestInflight,context};
}
const businessParams={select:'id,status',limit:'6'};

test('account A cached data is cleared on sign-out and never appears for account B',async()=>{
 let businessFetches=0;
 const {api,cache}=backendHarness(async(url,options)=>{
  if(url.includes('/rest/v1/businesses')){businessFetches++;return response(200,[{id:options.headers.Authorization.endsWith('user-a')?'A-private':'B-private'}]);}
  if(url.includes('/auth/v1/logout'))return response(204,null);
  if(url.includes('/auth/v1/token?grant_type=password'))return response(200,{access_token:'token-user-b',refresh_token:'refresh-user-b',expires_at:2000000000,user:{id:'user-b'}});
  return response(200,[]);
 });
 const a=await api.rest('businesses',businessParams);
 assert.equal(a[0].id,'A-private');
 assert.equal(cache.size,1);
 await api.signOut();
 assert.equal(cache.size,0,'signOut must clear request cache');
 await api.signIn('b@example.invalid','not-a-real-password');
 const b=await api.rest('businesses',businessParams);
 assert.equal(b[0].id,'B-private');
 assert.equal(businessFetches,2,'account B must fetch independently');
});

test('a pending account-A read cannot populate or satisfy account-B cache after account switch',async()=>{
 let resolveA,businessFetches=0;
 const {api,cache}=backendHarness((url,options)=>{
  if(url.includes('/rest/v1/businesses')&&options.headers.Authorization==='Bearer token-user-a'){
   businessFetches++;return new Promise(resolve=>{resolveA=()=>resolve(response(200,[{id:'A-late'}]));});
  }
  if(url.includes('/rest/v1/businesses')){businessFetches++;return Promise.resolve(response(200,[{id:'B-current'}]));}
  if(url.includes('/auth/v1/logout'))return Promise.resolve(response(204,null));
  if(url.includes('/auth/v1/token?grant_type=password'))return Promise.resolve(response(200,{access_token:'token-user-b',refresh_token:'refresh-user-b',expires_at:2000000000,user:{id:'user-b'}}));
  return Promise.resolve(response(200,[]));
 });
 const pendingA=api.rest('businesses',businessParams);
 await tick();
 await api.signOut();
 await api.signIn('b@example.invalid','not-a-real-password');
 const b=await api.rest('businesses',businessParams);
 assert.equal(b[0].id,'B-current');
 resolveA();
 await assert.rejects(pendingA,/تغيرت جلسة الدخول/);
 assert.equal(businessFetches,2);
 assert.equal(cache.size,1);
 assert.ok([...cache.keys()][0].startsWith('user-b|'));
 assert.equal(cache.values().next().value.value[0].id,'B-current');
});

test('public and authenticated GETs use separate cache entries when identity and URL match',async()=>{
 let calls=0;const authorization=[];
 const {api}=backendHarness(async(url,options)=>{
  if(url.includes('/rest/v1/businesses')){calls++;authorization.push(options.headers.Authorization||null);return response(200,[{id:options.headers.Authorization?'authenticated-only':'public-only'}]);}
  return response(200,[]);
 });
 const authenticated=await api.rest('businesses',businessParams);
 const publicRead=await api.rest('businesses',businessParams,{public:true});
 assert.equal(authenticated[0].id,'authenticated-only');
 assert.equal(publicRead[0].id,'public-only');
 assert.equal(calls,2,'the public-mode read must not reuse authenticated response');
 assert.deepEqual(authorization,['Bearer token-user-a',null]);
});

test('approved business photo cache is cleared and an old pending batch cannot repopulate it',async()=>{
 const ui=fs.readFileSync('reference-ui.js','utf8');
 const start=ui.indexOf('const approvedBusinessPhotoCache='),end=ui.indexOf('// V5 listing photographs',start);
 assert.ok(start>=0&&end>start,'approved photo cache block exists');
 let timerId=0;const timers=new Map(),listeners=new Map(),pendingOld=[];
 const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',base64='/9j/AAAAAAAAAAAA';
 let photoFetches=0;
 const window={addEventListener:(name,fn)=>listeners.set(name,fn)};
 const context={window,api:{rest:async()=>{photoFetches++;if(photoFetches===1)return new Promise(resolve=>pendingOld.push(resolve));return [{business_id:id,image_b64:base64}];}},
  demoOn:()=>false,validId:x=>x===id,AbortController,setTimeout:fn=>{const n=++timerId;timers.set(n,fn);return n;},clearTimeout:n=>timers.delete(n)};
 vm.runInNewContext(ui.slice(start,end)+';globalThis.__photoCache=approvedBusinessPhotoCache;globalThis.__flush=flushApprovedBusinessPhotos;',context);
 const oldPhoto=window.nargisApprovedBusinessPhoto(id);
 const oldFlush=context.__flush();
 await tick();
 listeners.get('nargis-auth-changed')();
 assert.equal(await oldPhoto,'');
 const newPhoto=window.nargisApprovedBusinessPhoto(id);
 await context.__flush();
 const value=await newPhoto;
 assert.equal(value,'data:image/jpeg;base64,'+base64);
 pendingOld[0]([{business_id:id,image_b64:base64}]);
 await oldFlush;
 await tick();
 assert.equal(photoFetches,2);
 assert.equal(context.__photoCache.get(id),value);
});

test('smart-ad catalogue cache is cleared on auth change and cannot satisfy another identity',async()=>{
 const source=fs.readFileSync('src/smart-ads-ui.jsx','utf8');
 const start=source.indexOf('function readCatalogue('),end=source.indexOf('export function useSmartPlacements',start);
 assert.ok(start>=0&&end>start,'real catalogue reader exists');
 const listeners=new Map();let calls=0,resolveA,resolveB;
 const window={addEventListener:(name,fn)=>listeners.set(name,fn),nargisSmartAdList:()=>{calls++;return new Promise(resolve=>{if(calls===1)resolveA=resolve;else resolveB=resolve;});}};
 const context={window,Date,AbortController};
 vm.runInNewContext('const catalogue=new Map();'+source.slice(start,end)+';globalThis.__catalogue=catalogue;globalThis.__readCatalogue=readCatalogue;',context);
 const old=context.__readCatalogue(['A01'],'user-a');
 await tick();
 listeners.get('nargis-auth-changed')();
 assert.equal(context.__catalogue.size,0);
 const current=context.__readCatalogue(['A01'],'user-b');
 await tick();
 assert.equal(calls,2,'new identity must start an independent catalogue read');
 resolveB([{id:'B'}]);assert.deepEqual(await current,[{id:'B'}]);
 resolveA([{id:'A'}]);assert.deepEqual(await old,[{id:'A'}]);
 assert.equal(context.__catalogue.size,1);
 assert.ok([...context.__catalogue.keys()][0].startsWith('user-b|'));
});
