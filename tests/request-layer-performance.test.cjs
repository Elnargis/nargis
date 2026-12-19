'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync('backend.js','utf8');
const start=source.indexOf('function nargisRequestCacheKey');
const end=source.indexOf('const api=(()=>{',start);
assert.ok(start>=0&&end>start,'request helper block exists');
const helpers=vm.runInNewContext(source.slice(start,end)+';({nargisRequestCacheKey,nargisRequestInflightKey,nargisRpcInflightKey,nargisIsReadOnlyRpc,nargisRpcMemoTtl,nargisShouldRetryRequest,nargisRequestErrorMessage,nargisClearRequestMaps,nargisCanStoreRequestCache,nargisInFlightRequest,nargisShouldInvalidateRequestCaches,nargisCreateRequestGate})');

test('request cache keys include identity and the complete URL path/query',()=>{
 const path='/rest/v1/app_sections?select=id&is_enabled=eq.true&limit=100';
 assert.notEqual(helpers.nargisRequestCacheKey('user-a',path),helpers.nargisRequestCacheKey('user-b',path));
 assert.notEqual(helpers.nargisRequestCacheKey('anon',path),helpers.nargisRequestCacheKey('user-a',path));
 assert.notEqual(helpers.nargisRequestCacheKey('user-a',path),helpers.nargisRequestCacheKey('user-a',path+'&area=eq.n1'));
 assert.equal(helpers.nargisRequestCacheKey(null,path),'anon|auth|'+path);
 assert.notEqual(helpers.nargisRequestCacheKey('user-a',path,'auth'),helpers.nargisRequestCacheKey('user-a',path,'public'));
 assert.notEqual(helpers.nargisRequestInflightKey('user-a','GET',path,'auth'),helpers.nargisRequestInflightKey('user-a','GET',path,'public'));
});

test('auth changes clear both cached values and pending in-flight GETs',()=>{
 const cache=new Map([['user-a|/rest/v1/app_sections',[{id:'shops'}]]]);
 const inflight=new Map([['user-a|GET|/rest/v1/app_sections',Promise.resolve([])]]);
 const rpcInflight=new Map([['user-a|POST|/rest/v1/rpc/admin_queue_counts|{}',Promise.resolve([])]]);
 helpers.nargisClearRequestMaps(cache,inflight,rpcInflight);
 assert.equal(cache.size,0);
 assert.equal(inflight.size,0);
 assert.equal(rpcInflight.size,0);
});

test('request-level cancellation is limited to GETs and verified idempotent read-only RPCs',()=>{
 assert.match(source,/const cancellableRead=method==='GET'\|\|\(method==='POST'&&idempotent===true&&path\.startsWith\('\/rest\/v1\/rpc\/'\)\)/);
 assert.match(source,/if\(signal&&!cancellableRead\)throw Error\('Cancellation is supported only for read-only requests\.'\)/);
});

test('safe data reads retry up to three attempts with transient errors only',()=>{
 const retry=helpers.nargisShouldRetryRequest;
 assert.equal(retry({method:'GET',path:'/rest/v1/businesses',network:true}),true);
 assert.equal(retry({method:'GET',path:'/rest/v1/businesses',status:503}),true);
 assert.equal(retry({method:'GET',path:'/rest/v1/businesses',status:500,errorCode:'57014'}),true);
 assert.equal(retry({method:'GET',path:'/rest/v1/businesses',status:500,errorCode:'42501'}),false);
 assert.equal(retry({method:'GET',path:'/rest/v1/businesses',status:500,errorCode:'PGRST204'}),false);
 assert.equal(retry({method:'GET',path:'/rest/v1/businesses',status:500,attempt:1}),true);
 assert.equal(retry({method:'GET',path:'/rest/v1/businesses',status:500,attempt:2}),false);
 assert.equal(retry({method:'GET',path:'/rest/v1/businesses',status:404}),false);
 assert.equal(retry({method:'GET',path:'/rest/v1/businesses',status:503,errorCode:'PGRST003'}),true,'connection-pool acquisition timeout is transient');
 assert.equal(retry({method:'GET',path:'/auth/v1/settings',network:true}),true,'Google auth GET retains its existing single retry');
 assert.equal(retry({method:'GET',path:'/auth/v1/settings',network:true,attempt:1}),false,'Google auth GET is not expanded to three attempts');
 assert.equal(retry({method:'POST',path:'/rest/v1/favorites',network:true}),false);
 assert.equal(retry({method:'PATCH',path:'/rest/v1/businesses',status:503}),false);
 assert.equal(retry({method:'POST',path:'/rest/v1/rpc/business_rating_summaries',idempotent:true,status:502}),true);
 assert.equal(retry({method:'POST',path:'/rest/v1/rpc/submit_business_rating',idempotent:false,status:502}),false);
});

test('REST gate covers GET reads and explicitly idempotent read-only RPC POSTs only',()=>{
 assert.match(source,/const limitedRead=\(method==='GET'&&path\.startsWith\('\/rest\/v1\/'\)\)\|\|\(method==='POST'&&idempotent===true&&path\.startsWith\('\/rest\/v1\/rpc\/'\)\)/);
 assert.match(source,/const fetched=limitedRead\?await restReadGate\(fetchAndRead,requestSignal\):await fetchAndRead\(\)/);
});
test('REST read gate caps concurrent requests and removes aborted queued work',async()=>{
 const gate=helpers.nargisCreateRequestGate(2);let active=0,maximum=0;
 const tasks=Array.from({length:6},()=>gate(async()=>{active++;maximum=Math.max(maximum,active);await new Promise(resolve=>setTimeout(resolve,8));active--;return true;}));
 await Promise.all(tasks);
 assert.equal(maximum,2);
 const serial=helpers.nargisCreateRequestGate(1);let release;
 const first=serial(()=>new Promise(resolve=>{release=resolve;}));
 await Promise.resolve();
 const controller=new AbortController();
 const queued=serial(()=>true,controller.signal);
 controller.abort();
 await assert.rejects(queued,error=>error.code==='NARGIS_ABORTED');
 release(true);await first;
});
test('data requests use a 10-second total deadline without changing Google auth defaults',()=>{
 assert.match(source,/const authRequest=String\(path\|\|''\)\.startsWith\('\/auth\/v1\/'\)/);
 assert.match(source,/authRequest\?\(method==='GET'\?8000:15000\):10000/);
 assert.match(source,/const requestDeadline=Date\.now\(\)\+requestTimeout/);
 assert.ok(source.includes('function nargisRetryDelay(attempt=0,auth=false)'), 'retry delay helper exists');
 assert.ok(source.includes('Math.min(1000,250*(2**Math.max(0,attempt)))'), 'data retries use capped exponential backoff');
 assert.ok(source.includes('auth?300+Math.floor(Math.random()*301)'), 'Google auth keeps its existing retry delay');
});

test('data error messages distinguish network, timeout, permissions and PostgREST failures',()=>{
 const message=helpers.nargisRequestErrorMessage;
 assert.match(message({code:'NARGIS_NETWORK'}),/اتصال الإنترنت/);
 assert.match(message({code:'NARGIS_TIMEOUT'}),/وقتًا أطول/);
 assert.match(message({code:'57014'}),/الخادم/);
 assert.match(message({code:'PGRST003'}),/وصلة قاعدة بيانات/);
 assert.match(message({code:'42501',status:500}),/الصلاحيات/);
 assert.match(message({code:'PGRST204',status:400}),/PGRST204/);
 assert.match(message({status:503}),/HTTP 503/);
});

test('identical concurrent GETs share one in-flight promise, while identity differs',async()=>{
 const pending=new Map();let calls=0;
 const key=helpers.nargisRequestInflightKey('user-a','GET','/rest/v1/app_sections?select=id');
 const factory=()=>{calls++;return new Promise(resolve=>setTimeout(()=>resolve(['ok']),5));};
 const first=helpers.nargisInFlightRequest(pending,key,factory);
 const second=helpers.nargisInFlightRequest(pending,key,factory);
 assert.equal(first,second);
 const other=helpers.nargisInFlightRequest(pending,helpers.nargisRequestInflightKey('user-b','GET','/rest/v1/app_sections?select=id'),factory);
 assert.notEqual(first,other);
 assert.deepEqual(await first,['ok']);
 assert.deepEqual(await other,['ok']);
 assert.equal(calls,2);
});

test('cache allowlist excludes private and administrative reads',()=>{
 assert.match(source,/resource==='app_sections'\)return 60000/);
 assert.match(source,/\['categories','areas','business_subcategories'\]/);
 assert.match(source,/resource==='businesses'&&params\.get\('limit'\)==='6'/);
 assert.match(source,/resource\.startsWith\('admin_'\)/);
 assert.match(source,/resource==='account_notices'/);
 assert.match(source,/resource==='smart_notice_inbox_v1'/);
 assert.match(source,/resource==='favorites'/);
 assert.match(source,/resource==='profiles'/);
});

test('auth event and sign-out invalidate request caches',()=>{
 assert.match(source,/addEventListener\('nargis-auth-changed',clearRequestCaches\)/);
 assert.match(source,/window\.nargisIdentityKey=\(\)=>api\.identityKey\(\)/);
 const signOut=source.slice(source.indexOf('async function signOut()'),source.indexOf('async function scopedResponse'));
 assert.match(signOut,/clearRequestCaches\(\)/);
});

test('session user is reused only after verification or a trusted auth response',()=>{
 assert.match(source,/sessionUserVerified=false/);
 assert.match(source,/if\(!verify&&sessionUserVerified&&session\?\.user\?\.id\)return session\.user/);
 assert.match(source,/sessionUserVerified=true;session\.user=u/);
 assert.match(source,/v5_admin_access_status/);
 assert.match(source,/function nargisRpcMemoTtl\(name\)/);
});

test('resident photo loader batches approved IDs and keeps an identity-cleared 30 item LRU',()=>{
 const ui=fs.readFileSync('reference-ui.js','utf8');
 assert.match(ui,/business_id:'in\.\('\+activeIds\.join\(','\)\+'/);
 assert.match(ui,/status:'eq\.approved'/);
 assert.match(ui,/setTimeout\(flushApprovedBusinessPhotos,30\)/);
 assert.match(ui,/approvedBusinessPhotoCache\.size>30/);
 assert.match(ui,/approvedBusinessPhotoInFlight\.clear\(\)/);
 assert.match(ui,/approvedBusinessPhotoInFlight\.get\(id\)===entry/);
 assert.match(ui,/entry\.consumers\.size/);
 assert.match(ui,/batch\.controller\.abort\(\)/);
 assert.match(ui,/addEventListener\('nargis-auth-changed'/);
 const photo=ui.slice(ui.indexOf('window.nargisApprovedBusinessPhoto=async'),ui.indexOf('// V5 listing photographs'));
 assert.doesNotMatch(photo,/business_id:'eq\.'\+id,status:'eq\.approved',limit:'1'/);
});

test('resident home starts from cached section IDs, preserves skeletons and throttles resume refresh',()=>{
 const home=fs.readFileSync('src/resident-home-workspace.jsx','utf8');
 assert.match(home,/nargisCachedVisibleSectionIds/);
 assert.match(home,/resident-category-skeleton/);
 assert.match(home,/now-lastSuccessfulLoad\.current>=60000/);
 assert.equal((home.match(/onClick=\{retryHome\}/g)||[]).length,2);
 assert.match(home,/الاتصال بطيء، ما زلنا نحمّل/);
 assert.doesNotMatch(home,/HomeAds/);
 assert.match(home,/homeAds\.ads\.A01&&<SmartPlacement placement="A01"/);
 const ref=fs.readFileSync('reference-ui.js','utf8');
 assert.match(ref,/nargisCachedVisibleSectionIds=\(\)=>/);
 assert.match(ref,/nargisVisibleSectionIds=async function/);
 assert.match(ref,/nargisDirectoryFilters=async\(\)=>/);
});

test('home ads fetch one bounded full candidate set and keep ranking client-side',()=>{
 const ref=fs.readFileSync('reference-ui.js','utf8');
 const fn=ref.slice(ref.indexOf('window.nargisSmartAdList=async function'),ref.indexOf('window.nargisSmartAdCreative=async function'));
 assert.match(fn,/limit:'1000',offset:'0'/);
 assert.equal((fn.match(/api\.rest\('ad_campaigns_v1'/g)||[]).length,1);
 assert.match(fn,/api\.rest\('rpc\/ad_delivery_load_v2'/);
 assert.doesNotMatch(fn,/api\.rpc\(/);
 assert.match(fn,/if\(batch\.length>=1000\)throw Error\('كتالوج الإعلانات تجاوز حد التحميل'\)/);
 const catalogueRead=fn.indexOf("api.rest('ad_campaigns_v1'");
 const overflowGuard=fn.indexOf("if(batch.length>=1000)");
 const deliveryRead=fn.indexOf("api.rest('rpc/ad_delivery_load_v2'");
 assert.ok(catalogueRead>=0&&catalogueRead<overflowGuard&&overflowGuard<deliveryRead,'overflow guard must follow catalogue read and precede delivery-load read');
 const smart=fs.readFileSync('src/smart-ads-ui.jsx','utf8');
 assert.match(smart,/entry\.settled&&Date\.now\(\)-entry\.time>=60000/);
 assert.match(smart,/identity\+'\|'\+ids\.join\(','\)/);
 assert.doesNotMatch(smart,/const visibility=.*refresh\(\)/);
});

test('service worker cache version and runtime URL remain build-derived',()=>{
 const vite=fs.readFileSync('vite.config.js','utf8');
 assert.match(vite,/const runtimeVersion=createHash\('sha256'\)/);
 assert.match(vite,/const version = digest\.digest\('hex'\)\.slice\(0, 10\)/);
 assert.match(vite,/nargis-shell-react-v2-\$\{version\}/);
 assert.match(vite,/runtimeURL\s*=\s*['"]\.\/legacy-runtime\.js\?v=/);
});


test('cache values cannot cross identities even for the same URL',()=>{
 const cache=new Map(),path='/rest/v1/app_sections?select=id&is_enabled=eq.true&limit=100';
 cache.set(helpers.nargisRequestCacheKey('user-a',path),[{id:'shops'}]);
 assert.deepEqual(cache.get(helpers.nargisRequestCacheKey('user-a',path)),[{id:'shops'}]);
 assert.equal(cache.get(helpers.nargisRequestCacheKey('user-b',path)),undefined);
 assert.equal(cache.get(helpers.nargisRequestCacheKey('anon',path)),undefined);
});

test('read-only RPC in-flight keys include identity, RPC name and arguments',async()=>{
 const key=helpers.nargisRpcInflightKey;
 const body={p_ids:'{a,b}'};
 assert.notEqual(key('user-a','admin_queue_counts',{}),key('user-b','admin_queue_counts',{}));
 assert.notEqual(key('user-a','admin_queue_counts',{}),key('user-a','v5_admin_access_status',{}));
 assert.notEqual(key('user-a','ad_delivery_load_v2',body),key('user-a','ad_delivery_load_v2',{p_ids:'{a,c}'}));
 const pending=new Map();let calls=0;
 const first=helpers.nargisInFlightRequest(pending,key('user-a','admin_queue_counts',{}),async()=>{calls++;return ['count'];});
 const second=helpers.nargisInFlightRequest(pending,key('user-a','admin_queue_counts',{}),async()=>{calls++;return ['duplicate'];});
 assert.equal(first,second);
 assert.deepEqual(await first,['count']);
 assert.equal(calls,1);
});


test('only verified read-only RPCs are retryable and UI-gating memo TTL stays at 30 seconds',()=>{
 for(const name of ['business_rating_summaries','business_rating_public_comments','business_rating_feedback','business_rating_quality_metrics','admin_queue_counts','v5_admin_access_status','my_account_control','ad_delivery_load_v2'])assert.equal(helpers.nargisIsReadOnlyRpc(name),true,name+' must be read-only');
 for(const name of ['submit_business_rating','record_smart_ad_v1','smart_broadcast_v2','admin_set_app_section_visibility'])assert.equal(helpers.nargisIsReadOnlyRpc(name),false,name+' must not be retried or deduplicated as a read');
 assert.equal(helpers.nargisRpcMemoTtl('admin_queue_counts'),30000);
 assert.equal(helpers.nargisRpcMemoTtl('my_account_control'),30000);
 assert.equal(helpers.nargisRpcMemoTtl('v5_admin_access_status'),30000);
 assert.equal(helpers.nargisRpcMemoTtl('business_rating_summaries'),0);
 assert.equal(helpers.nargisRpcMemoTtl('business_rating_public_comments'),0,'public comments use the business-scoped UI cache, not a second RPC memo');
 assert.equal(helpers.nargisRpcMemoTtl('submit_business_rating'),0);
});


test('successful writes invalidate UI-gating RPC memo without retrying or caching writes',()=>{
 assert.match(source,/if\(method!=='GET'&&!idempotent&&nargisShouldInvalidateRequestCaches\(path\)\)\{nargisClearRequestMaps\(requestCache,requestInflight,rpcInflight,rpcMemo\);requestCacheEpoch\+\+;rpcMemoEpoch\+\+;nargisDispatchDataCacheInvalidatedV1\(path\);\}/);
 assert.match(source,/memoEpoch===rpcMemoEpoch/);
 assert.match(source,/memoTtl=nargisRpcMemoTtl\(name\)/);
 assert.match(source,/if\(!nargisIsReadOnlyRpc\(name\)\|\|abortableRead\)return execute\(\)/);
 assert.equal(helpers.nargisShouldRetryRequest({method:'POST',path:'/rest/v1/rpc/submit_business_rating',idempotent:false,status:503}),false);
});


test('successful writes invalidate GET and RPC memo maps and block stale reads from repopulating cache',()=>{
 const cache=new Map([['user-a|/rest/v1/businesses?limit=6',[{id:'old'}]]]);
 const inflight=new Map([['user-a|GET|/rest/v1/businesses?limit=6',Promise.resolve([{id:'old'}])]]);
 const rpcInflight=new Map([['user-a|POST|/rest/v1/rpc/admin_queue_counts|{}',Promise.resolve([1])]]);
 const rpcMemo=new Map([['user-a|admin_queue_counts|{}',{at:1,value:[1]}]]);
 helpers.nargisClearRequestMaps(cache,inflight,rpcInflight,rpcMemo);
 assert.equal(cache.size,0);
 assert.equal(inflight.size,0);
 assert.equal(rpcInflight.size,0);
 assert.equal(rpcMemo.size,0);
 assert.equal(helpers.nargisCanStoreRequestCache('user-a','user-a',4,5),false,'pre-write read must not refill cache');
 assert.equal(helpers.nargisCanStoreRequestCache('user-a','user-a',5,5),true,'current read may populate cache');
 assert.equal(helpers.nargisCanStoreRequestCache('user-a','user-b',5,5),false,'another identity must not populate cache');
 assert.match(source,/if\(method!=='GET'&&!idempotent&&nargisShouldInvalidateRequestCaches\(path\)\)\{nargisClearRequestMaps\(requestCache,requestInflight,rpcInflight,rpcMemo\);requestCacheEpoch\+\+;rpcMemoEpoch\+\+;nargisDispatchDataCacheInvalidatedV1\(path\);\}/);
});

test('telemetry and notification read-state writes do not evict unrelated home caches',()=>{
 const shouldInvalidate=helpers.nargisShouldInvalidateRequestCaches;
 assert.equal(shouldInvalidate('/rest/v1/rpc/record_smart_ad_v1'),false);
 assert.equal(shouldInvalidate('/rest/v1/rpc/record_search_interest_v2'),false);
 assert.equal(shouldInvalidate('/rest/v1/smart_notice_inbox_v1?id=eq.notice-1'),false);
 assert.equal(shouldInvalidate('/rest/v1/businesses?id=eq.business-1'),true);
  assert.equal(shouldInvalidate('/rest/v1/rpc/submit_business_rating'),false,'rating summaries use targeted invalidation');
  assert.equal(shouldInvalidate('/rest/v1/rpc/reply_business_rating'),false,'public comments use business-scoped invalidation');
  assert.equal(shouldInvalidate('/rest/v1/rpc/moderate_business_rating'),false,'moderation uses business-scoped invalidation');
});
