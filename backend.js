'use strict';
function nargisPublicContactLinks(value){
 const local=String(value||'').replace(/\D/g,'');
 if(!/^01[0125]\d{8}$/.test(local))return null;
 return {tel:local,whatsapp:'20'+local.slice(1)};
}
if(typeof window!=='undefined')window.nargisPublicContactLinks=nargisPublicContactLinks;
// Separate public app origins; never transfer session tokens between origins.
const nargisAppOrigins=Object.freeze({resident:'https://elnargis.pages.dev',business:'https://nargis-business.pages.dev',control:'https://nargis-admin.pages.dev'});
function nargisNamedHost(host){return Object.values(nargisAppOrigins).some(origin=>host===origin.slice(8));}
function nargisAppHref(role,hash,loc=typeof location!=='undefined'?location:null){
 const entry={resident:'index.html',business:'business.html',control:'control.html'};
 if(!Object.hasOwn(entry,role))throw Error('Unknown app role');
 return (loc&&nargisNamedHost(loc.hostname)?nargisAppOrigins[role]+'/':entry[role])+(hash||'');
}
if(typeof window!=='undefined')window.nargisAppHref=nargisAppHref;
// Validate public content consistently for both legacy and React forms.
function nargisTextIssue(value){
 if(typeof value!=='string'||!/\p{L}/u.test(value))return 'اكتب نصًا واضحًا يحتوي على حروف.';
 const letters=value.normalize('NFKC').replace(/[^\p{L}]/gu,'').toLowerCase();
 if(letters.length>=5&&new Set(letters).size===1)return 'تجنب تكرار الحروف بشكل عشوائي.';
 if(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value))return 'احذف الرموز غير الصالحة.';
 return '';
}
function nargisValidatePublicWrite(table,body){
 const fields={businesses:['name','description'],catalog_items:['name','description'],offers:['title','description'],community_posts:['title','description','source'],request_replies:['message'],business_subcategories:['name'],group_campaigns:['title','description'],loyalty_programs:['reward']};
 if(!Object.hasOwn(fields,table)||!body)return;
 const optional=new Set(['public_location','hours_text','source']);
 for(const row of Array.isArray(body)?body:[body]){
  if(!row||typeof row!=='object')continue;
  for(const field of fields[table]){
   if(!Object.hasOwn(row,field))continue;
   const value=row[field];if((optional.has(field)||(table==='catalog_items'&&field==='description'))&&(value==null||String(value).trim()===''))continue;
   const issue=nargisTextIssue(value);if(issue){const e=new Error(issue);e.code='NARGIS_INVALID_TEXT';throw e;}
  }
  for(const field of ['price','old_price'])if(Object.hasOwn(row,field)&&row[field]!=null){const n=row[field];if(typeof n!=='number'||!Number.isFinite(n)||n<0||n>9999999999){const e=new Error('اكتب سعرًا رقميًا صالحًا.');e.code='NARGIS_INVALID_PRICE';throw e;}}
 }
}
function nargisRequestCacheKey(identity,path,mode='auth'){return String(identity||'anon')+'|'+String(mode||'auth')+'|'+String(path);}
function nargisRequestInflightKey(identity,method,path,mode='auth'){return String(identity||'anon')+'|'+String(method||'GET')+'|'+String(mode||'auth')+'|'+String(path);}
function nargisRpcInflightKey(identity,name,body){return nargisRequestInflightKey(identity,'POST','/rest/v1/rpc/'+String(name)+'|'+JSON.stringify(body??{}));}
function nargisIsReadOnlyRpc(name){return ['business_rating_summaries','business_rating_public_comments','business_rating_feedback','business_rating_quality_metrics','admin_queue_counts','v5_admin_access_status','v5_admin_access_list','get_business_directory_sections','push_public_key_v1','merchant_ad_campaigns_v1','my_account_control','ad_delivery_load_v2','notice_permissions_read_v2','broadcast_stats_v2','ad_admin_summary_v1','merchant_demand_v2','ad_admin_campaigns_read_v1'].includes(name);}
function nargisRpcMemoTtl(name){if(['my_account_control','v5_admin_access_status'].includes(name))return 30000;if(name==='admin_queue_counts')return 30000;if(['ad_admin_summary_v1','ad_admin_campaigns_read_v1','notice_permissions_read_v2','broadcast_stats_v2'].includes(name))return 15000;return 0;}
function nargisShouldRetryRequest({method='GET',path='',idempotent=false,attempt=0,status=0,network=false,errorCode=''}={}){
 const target=String(path||'');
 const safeData=target.startsWith('/rest/v1/')&&(method==='GET'||(method==='POST'&&idempotent===true&&target.startsWith('/rest/v1/rpc/')));
 const safeAuthRead=target.startsWith('/auth/v1/')&&method==='GET'&&attempt===0;
 const code=String(errorCode||'').toUpperCase();
 const transientDatabaseCode=code==='57014'||code==='PGRST003';
 const permanentCode=(/^[0-9A-Z]{5}$/.test(code)&&!transientDatabaseCode)||(/^PGRST/.test(code)&&!transientDatabaseCode);
 const transient=network||code==='57014'||(!permanentCode&&[500,502,503,504].includes(status));
 const authTransient=network||[500,502,503,504].includes(status);
 return (safeData&&attempt<2&&transient)||(safeAuthRead&&authTransient);
}
function nargisRequestErrorMessage(error){
 const code=String(error?.code||'').toUpperCase(),status=Number(error?.status)||0;
 if(code==='NARGIS_NETWORK')return 'تعذر الاتصال بالخادم. تحقق من اتصال الإنترنت ثم حاول مرة أخرى.';
 if(code==='PGRST003')return 'الخادم مشغول ولا تتوفر وصلة قاعدة بيانات الآن. أعد المحاولة بعد لحظات؛ هذا لا يعني بالضرورة أن الإنترنت مفصول.';
 if(code==='NARGIS_TIMEOUT'||code==='57014')return 'استغرق الخادم وقتًا أطول من المسموح لتنفيذ الاستعلام. حاول مرة أخرى، وإذا تكرر الخطأ فالمشكلة من معالجة البيانات على الخادم وليست بالضرورة من الإنترنت.';
 if(code==='42501'||status===401||status===403||code==='PGRST301')return 'تم رفض الوصول إلى البيانات بسبب الجلسة أو الصلاحيات. سجّل الدخول مجددًا أو اطلب مراجعة صلاحية الحساب.';
 if(code.startsWith('PGRST'))return 'رفضت واجهة البيانات الطلب ('+code+'). حدّث الصفحة، وإذا استمر الخطأ أرسل رمز الخطأ للدعم.';
 if(status>=500)return 'الخادم واجه خطأ مؤقتًا (HTTP '+status+'). حاول مرة أخرى بعد قليل.';
 if(status>=400)return 'رفض الخادم الطلب (HTTP '+status+'). راجع البيانات أو صلاحية الوصول.';
 if(code==='NARGIS_BAD_RESPONSE')return 'وصلت استجابة غير صالحة من الخادم. حاول مرة أخرى.';
 return 'تعذر تحميل البيانات لسبب غير معروف. حاول مرة أخرى.';
}
function nargisClearRequestMaps(cache,inflight,rpcInflight,rpcMemo){cache.clear();inflight.clear();if(rpcInflight)rpcInflight.clear();if(rpcMemo)rpcMemo.clear();}
function nargisCanStoreRequestCache(identity,currentIdentity,requestEpoch,currentEpoch){return identity===currentIdentity&&requestEpoch===currentEpoch;}
function nargisShouldInvalidateRequestCaches(path){const target=String(path||'').split('?')[0];return !['/rest/v1/smart_notice_inbox_v1','/rest/v1/rpc/record_smart_ad_v1','/rest/v1/rpc/record_search_interest_v2','/rest/v1/rpc/submit_business_rating','/rest/v1/rpc/reply_business_rating','/rest/v1/rpc/moderate_business_rating'].includes(target);}
function nargisStoreRequestCache(cache,key,value,maxSize=100){cache.set(key,value);while(cache.size>maxSize)cache.delete(cache.keys().next().value);}
function nargisInFlightRequest(map,key,factory){if(map.has(key))return map.get(key);const promise=Promise.resolve().then(factory);map.set(key,promise);return promise;}
function nargisCreateRequestGate(limit=3){
 const maximum=Math.max(1,Math.floor(Number(limit)||1)),queue=[];let active=0;
 const cancelled=()=>{const error=new Error('Request cancelled');error.name='AbortError';error.code='NARGIS_ABORTED';return error;};
 const drain=()=>{
  while(active<maximum&&queue.length){
   const job=queue.shift();
   if(job.signal&&job.abort)job.signal.removeEventListener('abort',job.abort);
   if(job.signal?.aborted){job.reject(cancelled());continue;}
   active++;
   Promise.resolve().then(job.task).then(job.resolve,job.reject).finally(()=>{active--;drain();});
  }
 };
 return (task,signal)=>new Promise((resolve,reject)=>{
  if(signal?.aborted){reject(cancelled());return;}
  const job={task,signal,resolve,reject,abort:null};
  if(signal){
   job.abort=()=>{const index=queue.indexOf(job);if(index<0)return;queue.splice(index,1);signal.removeEventListener('abort',job.abort);reject(cancelled());};
   signal.addEventListener('abort',job.abort,{once:true});
  }
  queue.push(job);drain();
 });
}
function nargisRetryDelay(attempt=0,auth=false){const delay=auth?300+Math.floor(Math.random()*301):Math.min(1000,250*(2**Math.max(0,attempt)))+Math.floor(Math.random()*101);return new Promise(resolve=>{if(typeof setTimeout==='function')setTimeout(resolve,delay);else resolve();});}
function nargisRecordRequestDiagnosticV1(entry){
 const row={at:new Date().toISOString(),...entry};
 if(typeof window!=='undefined'){
  const list=window.__NARGIS_REQUEST_DIAGNOSTICS__||(window.__NARGIS_REQUEST_DIAGNOSTICS__=[]);
  list.push(row);if(list.length>200)list.splice(0,list.length-200);
 }
 const failed=row.status===0||row.status>=400;
 const logger=failed?console.warn:console.info;
 logger?.call(console,'[NARGIS_REQUEST]',row);
 if(failed&&typeof window!=='undefined')window.nargisRecordStartupDiagnostic?.('api-request-failed',{
  endpoint:String(row.endpoint||'').split('?')[0].slice(0,120),
  method:String(row.method||'GET').slice(0,8),
  status:Number(row.status)||0,
  durationMs:Number(row.durationMs)||0,
  attempt:Number(row.attempt)||0,
  scope:row.scope?String(row.scope).slice(0,48):null
 });
}
function nargisDispatchDataCacheInvalidatedV1(endpoint){
 if(typeof window==='undefined'||typeof window.dispatchEvent!=='function'||typeof CustomEvent!=='function')return;
 window.dispatchEvent(new CustomEvent('nargis-data-cache-invalidated',{detail:{endpoint:String(endpoint||'').split('?')[0]}}));
}
function nargisWaitWithTimeoutV1(promise,timeoutMs){
 if(!Number.isFinite(timeoutMs)||timeoutMs<500)return promise;
 let timer;
 return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>{const e=new Error('انتهت مهلة انتظار جلسة الدخول.');e.code='NARGIS_TIMEOUT';reject(e);},timeoutMs);})]).finally(()=>clearTimeout(timer));
}
const api=(()=>{
 const url='https://bgvexegmjzzwjnovikqx.supabase.co',key='sb_publishable_BSDwTgInsTY6Y4vLm6Cm_g_h4esrJkh',sessionKey='nargis-session-v2';
 let session=null,refreshing=null,sessionEpoch=0,identityEpoch=0,recoveryToken=null,authAttempt=0,userCache=null,userLookup=null,sessionUserVerified=false;
 const userCacheTtlMs=10000;
 // Recovery credentials are kept only in memory; never adopt them as a login session.
 if(typeof location!=='undefined' && typeof history!=='undefined'){
  const params=new URLSearchParams(String(location.hash||'').replace(/^#/,''));
  if(nargisNamedHost(location.hostname)&&location.protocol==='https:'&&(params.has('error')||params.has('error_code')||params.has('error_description')||params.has('access_token')||params.has('refresh_token'))){
   // Official apps accept only PKCE callbacks. Never adopt fragment tokens or expose provider error text.
   try{sessionStorage.removeItem(sessionKey+':google-pkce:'+url);}catch{}
   if(typeof window!=='undefined')window.nargisGoogleReturn='تعذر إكمال الدخول بجوجل. حاول مرة أخرى من نفس المتصفح.';
   history.replaceState(null,'',location.pathname+location.search+'#account');
  }else if(params.get('type')==='recovery'&&params.get('access_token')&&!params.has('error')){
   recoveryToken=params.get('access_token');history.replaceState(null,'',location.pathname+'#reset-password');
  }else if(params.has('error')||params.has('access_token')||params.has('refresh_token')){
   // A confirmation link must not silently replace an existing account session.
   // Remove credentials/errors from the fragment and guide the user to explicit sign-in.
   if(typeof window!=='undefined')window.nargisEmailReturn=params.has('error')?'error':'confirmation';
   history.replaceState(null,'',location.pathname+'#account');
  }
 }
try{session=JSON.parse(localStorage.getItem(sessionKey))}catch{}
 function save(s){sessionUserVerified=false;const changed=Boolean(session)!==Boolean(s)||session?.user?.id!==s?.user?.id;sessionEpoch++;userCache=null;userLookup=null;if(changed)identityEpoch++;session=s;try{if(s)localStorage.setItem(sessionKey,JSON.stringify(s));else localStorage.removeItem(sessionKey)}catch{}if(typeof window!=='undefined'&&typeof window.dispatchEvent==='function'&&typeof Event==='function'){window.dispatchEvent(new Event('nargis-auth-session-updated'));if(changed)window.dispatchEvent(new Event('nargis-auth-changed'));}}
 const requestCache=new Map(),requestInflight=new Map(),rpcInflight=new Map(),rpcMemo=new Map(),restReadGate=nargisCreateRequestGate(3);let requestCacheEpoch=0,rpcMemoEpoch=0;
 function clearRequestCaches(){nargisClearRequestMaps(requestCache,requestInflight,rpcInflight,rpcMemo);requestCacheEpoch++;rpcMemoEpoch++;}
 function requestIdentity(){return session?.user?.id||'anon';}
 function requestCacheTtl(path,method){
  if(method!=='GET'||!path.startsWith('/rest/v1/'))return 0;
  const [resource,query='']=path.slice('/rest/v1/'.length).split('?'),params=new URLSearchParams(query);
  if(resource==='account_notices')return 20000;
  if(resource==='smart_broadcasts_v1')return 15000;
  if(resource.startsWith('admin_')||resource.includes('moderation')||resource==='smart_notice_inbox_v1'||resource==='favorites'||resource==='profiles')return 0;
  if(resource==='app_sections')return 60000;
  if(resource==='entity_photos'&&params.get('status')==='eq.approved'&&params.get('select')==='business_id,image_b64')return 300000;
  if(['categories','areas','business_subcategories'].includes(resource))return 600000;
  if(resource==='home_ad_slots'&&params.get('limit')==='3'&&params.get('enabled')==='eq.true')return 60000;
  if(resource==='businesses'&&params.get('limit')==='6')return 60000;
  if(resource==='ad_campaigns_v1'&&params.has('placements')&&params.get('limit')==='1000')return 60000;
  return 0;
 }
 if(typeof window!=='undefined'&&typeof window.addEventListener==='function')window.addEventListener('nargis-auth-changed',clearRequestCaches);
 async function request(path,{method='GET',body,token,prefer,idempotent=false,skipCache=false,timeoutMs,noRetry=false,diagnosticScope,signal}={}){
  const authRequest=String(path||'').startsWith('/auth/v1/');
  const requestTimeout=Number.isFinite(timeoutMs)?Math.max(500,timeoutMs):(authRequest?(method==='GET'?8000:15000):10000);
  const requestDeadline=Date.now()+requestTimeout;
  const cacheTtl=requestCacheTtl(path,method),identity=requestIdentity(),requestEpoch=requestCacheEpoch,authMode=token?'auth':'public',cacheKey=nargisRequestCacheKey(identity,path,authMode),inflightKey=nargisRequestInflightKey(identity,method,path,authMode);
  if(signal?.aborted){const e=new Error('Request cancelled');e.name='AbortError';e.code='NARGIS_ABORTED';throw e;}
  const cancellableRead=method==='GET'||(method==='POST'&&idempotent===true&&path.startsWith('/rest/v1/rpc/'));
  if(signal&&!cancellableRead)throw Error('Cancellation is supported only for read-only requests.');
  const abortableRead=method==='GET'&&!!signal;
  if(cacheTtl&&!skipCache){
   const cached=requestCache.get(cacheKey);
   if(cached){
    if(Date.now()-cached.at>=cacheTtl&&!requestInflight.has(inflightKey))request(path,{method,token,prefer,idempotent,skipCache:true,timeoutMs,diagnosticScope}).catch(()=>{});
    nargisRecordRequestDiagnosticV1({endpoint:path.split('?')[0],method,durationMs:0,status:200,attempt:0,scope:diagnosticScope||null,cache:true});
     return cached.value;
   }
  }
  if(method==='GET'&&!abortableRead&&requestInflight.has(inflightKey))return requestInflight.get(inflightKey);
  const headers={apikey:key,Accept:'application/json'};if(token)headers.Authorization='Bearer '+token;if(body!==undefined)headers['Content-Type']='application/json';if(prefer)headers.Prefer=prefer;
  const execute=async()=>{
   let attempt=0;
   while(true){
    let r,raw,data=null,timeoutController=null,timeoutId=null,externalAbortHandler=null,timedOut=false;
    const requestStarted=Date.now();
    const remainingTimeout=requestDeadline-Date.now();
    if(remainingTimeout<=0){const e=new Error('انتهت مهلة تحميل البيانات بعد 10 ثوانٍ.');e.code='NARGIS_TIMEOUT';throw e;}
    const attemptTimeout=Math.min(remainingTimeout,remainingTimeout>8500?8000:remainingTimeout);
    let requestSignal;
    if(typeof AbortController!=='undefined'){
     timeoutController=new AbortController();
     timeoutId=setTimeout(()=>{timedOut=true;timeoutController.abort();},attemptTimeout);
     if(signal){
      externalAbortHandler=()=>timeoutController.abort();
      signal.addEventListener('abort',externalAbortHandler,{once:true});
      if(signal.aborted)timeoutController.abort();
     }
     requestSignal=timeoutController.signal;
    }else if(typeof AbortSignal!=='undefined'&&AbortSignal.timeout)requestSignal=AbortSignal.timeout(attemptTimeout);
    if(signal?.aborted){if(timeoutId)clearTimeout(timeoutId);if(externalAbortHandler)signal.removeEventListener('abort',externalAbortHandler);const e=new Error('Request cancelled');e.name='AbortError';e.code='NARGIS_ABORTED';throw e;}
    try{
     const fetchAndRead=async()=>{const response=await fetch(url+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',...(requestSignal?{signal:requestSignal}:{})});const text=await response.text();return {response,text};};
     const limitedRead=(method==='GET'&&path.startsWith('/rest/v1/'))||(method==='POST'&&idempotent===true&&path.startsWith('/rest/v1/rpc/'));
     const fetched=limitedRead?await restReadGate(fetchAndRead,requestSignal):await fetchAndRead();
     r=fetched.response;raw=fetched.text;
     try{data=raw?JSON.parse(raw):null}catch{}
     nargisRecordRequestDiagnosticV1({endpoint:path.split('?')[0],method,durationMs:Date.now()-requestStarted,status:r.status,attempt:attempt+1,scope:diagnosticScope||null,...(!r.ok?{errorCode:data?.error_code||data?.code||null,errorMessage:data?.message||data?.error_description||data?.error||(raw?raw.slice(0,240):'HTTP '+r.status)}:{})});
    }catch(error){
     if(timeoutId)clearTimeout(timeoutId);
     if(externalAbortHandler)signal.removeEventListener('abort',externalAbortHandler);
     if(signal?.aborted&&!timedOut){const e=new Error('Request cancelled');e.name='AbortError';e.code='NARGIS_ABORTED';throw e;}
     nargisRecordRequestDiagnosticV1({endpoint:path.split('?')[0],method,durationMs:Date.now()-requestStarted,status:0,attempt:attempt+1,scope:diagnosticScope||null,errorCode:error?.name||'network',errorMessage:error?.message||String(error||'network error')});
     const isTimeout=timedOut||error?.name==='TimeoutError'||error?.name==='AbortError';
     const errorCode=isTimeout?'NARGIS_TIMEOUT':'NARGIS_NETWORK';
     const retry=nargisShouldRetryRequest({method,path,idempotent,attempt,network:true,errorCode});
     if(!noRetry&&retry&&Date.now()<requestDeadline){attempt++;await nargisRetryDelay(attempt-1,authRequest);continue;}
     const message=authRequest
      ?(method==='GET'?'تعذر الاتصال. تحقق من الإنترنت وحاول مرة أخرى.':'تعذر تأكيد نتيجة العملية. تحقق من حالتها قبل إعادة المحاولة.')
      :method==='GET'
       ?(isTimeout?'انتهت مهلة تحميل البيانات. حاول مرة أخرى.':'تعذر الاتصال. تحقق من الإنترنت وحاول مرة أخرى.')
       :'تعذر تأكيد نتيجة العملية. تحقق من حالتها قبل إعادة المحاولة.';
     const e=new Error(message);e.code=errorCode;throw e;
    }finally{if(timeoutId)clearTimeout(timeoutId);if(externalAbortHandler)signal.removeEventListener('abort',externalAbortHandler);}
    try{data=raw?JSON.parse(raw):null}catch{if(r.ok){const e=new Error('استجابة غير صالحة من الخادم. تحقق من حالة العملية.');e.code='NARGIS_BAD_RESPONSE';throw e;}}
    if(!r.ok){
     const responseCode=typeof data?.error_code==='string'?data.error_code:typeof data?.code==='string'?data.code:'';
     if(!noRetry&&nargisShouldRetryRequest({method,path,idempotent,attempt,status:r.status,errorCode:responseCode})&&Date.now()<requestDeadline){attempt++;await nargisRetryDelay(attempt-1);continue;}
     const e=new Error('تعذر إتمام العملية ('+r.status+')');e.status=r.status;e.code=typeof data?.error_code==='string'?data.error_code:typeof data?.code==='string'?data.code:'';if(data?.message==='daily write limit exceeded')e.message='تم بلوغ الحد اليومي للنشر. حاول مرة أخرى غدًا.';throw e;
    }
    if(cacheTtl&&nargisCanStoreRequestCache(identity,requestIdentity(),requestEpoch,requestCacheEpoch))nargisStoreRequestCache(requestCache,cacheKey,{at:Date.now(),value:data});
    if(method!=='GET'&&!idempotent&&nargisShouldInvalidateRequestCaches(path)){nargisClearRequestMaps(requestCache,requestInflight,rpcInflight,rpcMemo);requestCacheEpoch++;rpcMemoEpoch++;nargisDispatchDataCacheInvalidatedV1(path);}
    return data;
   }
  };
  if(method==='GET'&&!abortableRead){const task=nargisInFlightRequest(requestInflight,inflightKey,execute);try{return await task}finally{if(requestInflight.get(inflightKey)===task)requestInflight.delete(inflightKey);}}
  return execute();
 }
 function accept(s){if(!s?.access_token||!s?.refresh_token)return false;save({access_token:s.access_token,refresh_token:s.refresh_token,expires_at:s.expires_at||Math.floor(Date.now()/1000)+(s.expires_in||3600),user:s.user});sessionUserVerified=false;return true}
 // Google OAuth uses a single-use PKCE verifier bound to this tab and origin.
 const googleKey=sessionKey+':google-pkce:'+url;
 function googleRedirect(){if(typeof location==='undefined')return null;if(nargisNamedHost(location.hostname)&&location.protocol==='https:')return location.origin+'/';return null;}
 function googleMessage(message){if(typeof window!=='undefined')window.nargisGoogleReturn=message;}
 async function googleEnabled(){try{return (await request('/auth/v1/settings'))?.external?.google===true;}catch{return false;}}
 function googleBase64(bytes){return btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');}
 async function signInGoogle(){
  const redirect=googleRedirect();if(!redirect||session)throw Error('افتح التطبيق الرسمي وسجّل الخروج أولًا.');
  const attempt=++authAttempt,epoch=sessionEpoch;
  if(!await googleEnabled())throw Error('تسجيل الدخول بجوجل غير متاح حاليًا.');
  const verifier=googleBase64(crypto.getRandomValues(new Uint8Array(32)));
  const challenge=googleBase64(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))));
  if(attempt!==authAttempt||epoch!==sessionEpoch||session)throw Error('تم إلغاء محاولة الدخول.');
  const pending={verifier,redirect,created:Date.now()};sessionStorage.setItem(googleKey,JSON.stringify(pending));
  const params=new URLSearchParams({provider:'google',redirect_to:redirect,code_challenge:challenge,code_challenge_method:'s256'});
  location.assign(url+'/auth/v1/authorize?'+params);
 }
 async function finishGoogle(){
  if(typeof location==='undefined'||typeof history==='undefined')return;
  const params=new URLSearchParams(location.search||''),code=params.get('code');
  if(!code&&!params.has('error'))return;
  let pending;try{pending=JSON.parse(sessionStorage.getItem(googleKey));sessionStorage.removeItem(googleKey);}catch{}
  if(!pending&&!code)return;
  for(const name of ['code','error','error_code','error_description'])params.delete(name);
  history.replaceState(null,'',location.pathname+(params.toString()?'?'+params:'')+'#account');
  if(!code||!pending||pending.redirect!==googleRedirect()||typeof pending.created!=='number'||Date.now()-pending.created<0||Date.now()-pending.created>600000||!/^[A-Za-z0-9_-]{43}$/.test(pending.verifier||'')||session){googleMessage('تعذر إكمال الدخول بجوجل. ابدأ من نفس المتصفح مرة أخرى.');return;}
  const attempt=++authAttempt,epoch=sessionEpoch;
  try{
   const result=await request('/auth/v1/token?grant_type=pkce',{method:'POST',body:{auth_code:code,code_verifier:pending.verifier}});
   if(attempt!==authAttempt||epoch!==sessionEpoch)return;
   if(!result?.user?.id||!accept(result))throw Error('invalid OAuth response');
  }catch{googleMessage('تعذر إكمال الدخول بجوجل. حاول مرة أخرى من نفس المتصفح.');}
 }
 const googleReturn=typeof location!=='undefined'&&/(?:^|[?&])(?:code|error)=/.test(location.search||'')?finishGoogle().catch(()=>googleMessage('تعذر إكمال الدخول بجوجل.')):null;
 async function access(options={}){
  if(googleReturn)await nargisWaitWithTimeoutV1(googleReturn,options.timeoutMs);
  if(!session)return null;if(session.expires_at>Date.now()/1000+60)return session.access_token;
  const epoch=sessionEpoch;if(refreshing?.epoch===epoch)return nargisWaitWithTimeoutV1(refreshing.promise,options.timeoutMs);
  const task={epoch,promise:null},refreshToken=session.refresh_token;refreshing=task;
  task.promise=(async()=>{try{const s=await request('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:refreshToken},...(options.timeoutMs?{timeoutMs:options.timeoutMs,noRetry:true}:{}),...(options.diagnosticScope?{diagnosticScope:options.diagnosticScope}:{})});if(epoch!==sessionEpoch)return null;if(!accept(s))throw Error('invalid session');return session.access_token}catch(e){if(epoch===sessionEpoch&&(e.status===400||e.status===401||e.status===403))save(null);throw e}finally{if(refreshing===task)refreshing=null}})();
  return task.promise;
 }
 // Never send a deferred request using an earlier account's credentials after a session switch.
 function assertCurrentToken(hadSession,token,required=false){if((token&&token!==session?.access_token)||(hadSession&&!token)||(required&&!token))throw Error('تغيرت جلسة الدخول. أعد المحاولة.');}
 async function signIn(email,password){const attempt=++authAttempt;const s=await request('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}});if(attempt!==authAttempt)throw Error('تم إلغاء محاولة الدخول');if(!accept(s))throw Error('لم يتم تسجيل الدخول');return s.user}
 function confirmationURL(){if(typeof location==='undefined'||location.protocol!=='https:')return null;if(nargisNamedHost(location.hostname))return location.origin+'/';return /^(?:[a-z0-9-]+\.)?nargis-dev-preview\.pages\.dev$/.test(location.hostname)?'https://nargis-dev-preview.pages.dev/':location.origin+location.pathname;}
 async function signUp(email,password){const attempt=++authAttempt;const redirect=confirmationURL();const s=await request('/auth/v1/signup'+(redirect?'?redirect_to='+encodeURIComponent(redirect):''),{method:'POST',body:{email,password}});if(attempt!==authAttempt)throw Error('تم إلغاء محاولة التسجيل');return accept(s)}
 async function resendConfirmation(email){const redirect=confirmationURL();return request('/auth/v1/resend'+(redirect?'?redirect_to='+encodeURIComponent(redirect):''),{method:'POST',body:{type:'signup',email}})}
 async function recover(email){const redirect=confirmationURL();if(!redirect)throw Error('يلزم فتح التطبيق عبر HTTPS لاستعادة الحساب.');return request('/auth/v1/recover?redirect_to='+encodeURIComponent(redirect),{method:'POST',body:{email}})}
 async function recoveryUser(){if(!recoveryToken)throw Error('رابط الاستعادة غير متاح');return request('/auth/v1/user',{token:recoveryToken})}
 async function completeRecovery(password){if(!recoveryToken)throw Error('رابط الاستعادة غير متاح');const token=recoveryToken,epoch=sessionEpoch,attempt=authAttempt;await request('/auth/v1/user',{method:'PUT',token,body:{password}});if(recoveryToken===token)recoveryToken=null;if(attempt===authAttempt)++authAttempt;if(epoch===sessionEpoch)save(null);try{await request('/auth/v1/logout?scope=global',{method:'POST',token});return true}catch{return false}}
 function cancelRecovery(){recoveryToken=null}
 async function sessionUser({timeoutMs=2600,diagnosticScope}={}){
  const token=await access({timeoutMs,diagnosticScope});
  if(!token||token!==session?.access_token||typeof session?.user?.id!=='string')return null;
  // The access token is still validated by Supabase RLS on every data request; this avoids a redundant /auth/v1/user waterfall.
  return session.user;
 }
 async function user({verify=false}={}){
  const token=await access();
  if(!token||token!==session?.access_token)return null;
  // The authenticated session already carries its verified user; avoid a network lookup for UI reads.
  if(!verify&&sessionUserVerified&&session?.user?.id)return session.user;
  const epoch=sessionEpoch,now=Date.now();
  if(!verify&&userCache&&userCache.token===token&&userCache.epoch===epoch&&now-userCache.at<userCacheTtlMs)return userCache.value;
  if(userLookup&&userLookup.token===token&&userLookup.epoch===epoch)return userLookup.promise;
  const lookup={token,epoch,promise:null};
  lookup.promise=(async()=>{
   try{
    const u=await request('/auth/v1/user',{token});
    if(epoch!==sessionEpoch||token!==session?.access_token)return null;
    if(u&&typeof u.id==='string'){sessionUserVerified=true;session.user=u;try{localStorage.setItem(sessionKey,JSON.stringify(session))}catch{}userCache={token,epoch,at:Date.now(),value:u};}
    return u;
   }catch(e){
    if(e.status===401||e.status===403){if(epoch===sessionEpoch)save(null);return null}
    throw e;
   }finally{if(userLookup===lookup)userLookup=null}
  })();
  userLookup=lookup;
  return lookup.promise;
 }
 async function signOut(){
 const attempt=++authAttempt,identity=identityEpoch;
 const stillCurrent=()=>attempt===authAttempt&&identity===identityEpoch;
 clearRequestCaches();
 try{sessionStorage.removeItem(googleKey)}catch{}
 if(typeof window!=='undefined'&&typeof window.nargisDisablePush==='function'){
  let timer;
  try{await Promise.race([window.nargisDisablePush(stillCurrent),new Promise(resolve=>{timer=setTimeout(resolve,4000)})])}catch{}finally{clearTimeout(timer)}
 }
 // A slow push shutdown must never clear or revoke a newer login.
 if(!stillCurrent())return;
 const hadSession=!!session,token=session?.access_token;save(null);
 if(!hadSession&&typeof window!=='undefined'&&typeof window.dispatchEvent==='function'&&typeof Event==='function')window.dispatchEvent(new Event('nargis-auth-changed'));
 if(token)await request('/auth/v1/logout?scope=local',{method:'POST',token});
}
 async function scopedResponse(path,options){const epoch=identityEpoch;try{const result=await request(path,options);if(epoch!==identityEpoch)throw Error('تغيرت جلسة الدخول. أعد المحاولة.');return result}catch(error){if(epoch!==identityEpoch)throw Error('تغيرت جلسة الدخول. أعد المحاولة.');throw error}}
 const publicReadTables=new Set(['app_sections','businesses','areas','categories','business_subcategories','catalog_items','offers','entity_photos','rpc/business_rating_summaries']);
 async function rest(table,params={},options={}){if(!/^(?:rpc\/)?[a-z_][a-z0-9_]*$/.test(table))throw Error('مسار بيانات غير صالح.');const method=options.method||'GET';if(['POST','PATCH','PUT'].includes(method))nargisValidatePublicWrite(table,options.body);const q=new URLSearchParams(params),path='/rest/v1/'+table+'?'+q;if(options.public===true){if(method!=='GET'||!publicReadTables.has(table))throw Error('القراءة العامة غير مسموحة لهذا المسار.');const {public:publicMode,forceRefresh,...requestOptions}=options;return request(path,{...requestOptions,method,skipCache:forceRefresh===true});}const {forceRefresh,...requestOptions}=options;const hadSession=!!session,token=await access({timeoutMs:options.timeoutMs,diagnosticScope:options.diagnosticScope});assertCurrentToken(hadSession,token,method!=='GET');return scopedResponse(path,{...requestOptions,method,token,skipCache:forceRefresh===true});}
 async function rpc(name,body,options={}){
  if(!/^[a-z_][a-z0-9_]*$/.test(name))throw Error('invalid rpc');
  const abortableRead=nargisIsReadOnlyRpc(name)&&!!options.signal;
  if(options.signal&&!nargisIsReadOnlyRpc(name))throw Error('Cancellation is supported only for read-only RPC requests.');
  if(options.signal?.aborted){const e=new Error('Request cancelled');e.name='AbortError';e.code='NARGIS_ABORTED';throw e;}
  const hadSession=!!session,token=await access({timeoutMs:options.timeoutMs,diagnosticScope:options.diagnosticScope});assertCurrentToken(hadSession,token,true);
  if(options.signal?.aborted){const e=new Error('Request cancelled');e.name='AbortError';e.code='NARGIS_ABORTED';throw e;}
  const identity=requestIdentity(),memoTtl=nargisRpcMemoTtl(name),memoKey=identity+'|'+name+'|'+JSON.stringify(body??{}),memoEpoch=rpcMemoEpoch;
  if(memoTtl){const cached=rpcMemo.get(memoKey);if(cached&&Date.now()-cached.at<memoTtl){nargisRecordRequestDiagnosticV1({endpoint:'/rest/v1/rpc/'+name,method:'POST',durationMs:0,status:200,attempt:0,scope:options.diagnosticScope||null,cache:true});return cached.value;}}
  const path='/rest/v1/rpc/'+name,key=nargisRpcInflightKey(identity,name,body);
  const execute=async()=>{
   const result=await scopedResponse(path,{method:'POST',body,token,idempotent:nargisIsReadOnlyRpc(name),...(options.timeoutMs?{timeoutMs:options.timeoutMs}:{}),...(options.noRetry===true?{noRetry:true}:{}),...(options.diagnosticScope?{diagnosticScope:options.diagnosticScope}:{}),...(options.signal?{signal:options.signal}:{})});
   if(memoTtl&&hadSession&&requestIdentity()===identity&&memoEpoch===rpcMemoEpoch)rpcMemo.set(memoKey,{at:Date.now(),value:result});
   return result;
  };
  if(!nargisIsReadOnlyRpc(name)||abortableRead)return execute();
  const task=nargisInFlightRequest(rpcInflight,key,execute);
  try{return await task;}finally{if(rpcInflight.get(key)===task)rpcInflight.delete(key);}
 }
 async function adEvent(body){const hadSession=!!session,token=await access();assertCurrentToken(hadSession,token);return scopedResponse('/rest/v1/rpc/record_smart_ad_v1',{method:'POST',body,token});}
 async function searchInterest(body){const hadSession=!!session,token=await access();assertCurrentToken(hadSession,token);return scopedResponse('/rest/v1/rpc/record_search_interest_v2',{method:'POST',body,token});}
 function noticeImageUrl(path){return typeof path==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/i.test(path)?url+'/storage/v1/object/public/nargis-notice-images-v2/'+path:'';}
 async function uploadNoticeImage(path,file){if(!noticeImageUrl(path)||!file||file.size>204800||!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('invalid image');const epoch=identityEpoch,hadSession=!!session,token=await access();assertCurrentToken(hadSession,token,true);const r=await fetch(url+'/storage/v1/object/nargis-notice-images-v2/'+path,{method:'POST',headers:{apikey:key,Authorization:'Bearer '+token,'Content-Type':file.type,'Cache-Control':'max-age=86400','x-upsert':'false'},body:file,signal:AbortSignal.timeout(20000)});if(!r.ok||epoch!==identityEpoch)throw Error('تعذر رفع الصورة');return true;}
 function validMfaFactorId(id){return typeof id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);}
 async function mfaRequest(path,options={}){
  const token=await access();if(!token)throw Error('تسجيل الدخول مطلوب');
  const epoch=sessionEpoch,identity=identityEpoch;
  const result=await request(path,{...options,token});
  if(epoch!==sessionEpoch||identity!==identityEpoch||token!==session?.access_token)throw Error('تغيرت جلسة الدخول. أعد المحاولة.');
  return result;
 }
 async function mfaFactors(){return mfaRequest('/auth/v1/factors');}
 function mfaTokenAal(){
  const part=String(session?.access_token||'').split('.')[1];
  if(!part)return 'aal1';
  try{
   const base64=part.replace(/-/g,'+').replace(/_/g,'/');
   const binary=atob(base64+'='.repeat((4-base64.length%4)%4));
   const bytes=Uint8Array.from(binary,char=>char.charCodeAt(0));
   const claims=JSON.parse(new TextDecoder().decode(bytes));
   return claims?.aal==='aal2'?'aal2':'aal1';
  }catch{return 'aal1';}
 }
 async function mfaAdminState(){
  const currentUser=await user();
  if(!currentUser?.id)return {isAdmin:false,aal:'aal1',verified:[]};
  const token=session?.access_token,epoch=sessionEpoch,identity=identityEpoch;
  const stable=()=>epoch===sessionEpoch&&identity===identityEpoch&&token===session?.access_token&&currentUser.id===session?.user?.id;
  const membership=await rest('admin_members',{select:'user_id',user_id:'eq.'+currentUser.id,limit:'1'});
  if(!stable())throw Error('تغيرت جلسة الدخول أثناء فحص المصادقة');
  if(!Array.isArray(membership))throw Error('تعذر التحقق من عضوية الإدارة');
  if(!membership.length)return {isAdmin:false,aal:'aal1',verified:[]};
  const payload=await mfaFactors();
  if(!stable())throw Error('تغيرت جلسة الدخول أثناء فحص المصادقة');
  if(!Array.isArray(payload?.all)&&!Array.isArray(payload?.totp))throw Error('تعذر قراءة عوامل المصادقة');
  const all=Array.isArray(payload?.all)?payload.all:[...payload.totp];
  const verifiedFactors=all.filter(f=>f?.factor_type==='totp'&&f.status==='verified');
  if(verifiedFactors.some(f=>!validMfaFactorId(f?.id)))throw Error('تعذر التحقق من عامل مصادقة موثّق');
  const verified=verifiedFactors.map(f=>({id:f.id,friendly_name:typeof f.friendly_name==='string'?f.friendly_name.slice(0,80):'تطبيق المصادقة'}));
  return {isAdmin:true,aal:mfaTokenAal(),verified};
 }

 async function mfaEnroll(){return mfaRequest('/auth/v1/factors',{method:'POST',body:{factor_type:'totp',friendly_name:'Nargis Admin',issuer:'Nargis'}});}
 async function mfaChallenge(factorId){
  if(!validMfaFactorId(factorId))throw Error('معرّف عامل المصادقة غير صالح');
  return mfaRequest('/auth/v1/factors/'+encodeURIComponent(factorId)+'/challenge',{method:'POST',body:{}});
 }
 async function mfaVerify(factorId,challengeId,code){
  if(!validMfaFactorId(factorId)||!validMfaFactorId(challengeId)||typeof code!=='string'||!/^[0-9]{6}$/.test(code))throw Error('رمز التحقق غير صالح');
  const token=await access();if(!token)throw Error('تسجيل الدخول مطلوب');const epoch=sessionEpoch,identity=identityEpoch;
  const result=await request('/auth/v1/factors/'+encodeURIComponent(factorId)+'/verify',{method:'POST',token,body:{challenge_id:challengeId,code}});
  if(epoch!==sessionEpoch||identity!==identityEpoch||token!==session?.access_token)throw Error('تغيرت جلسة الدخول. أعد المحاولة.');
  if(!accept(result))throw Error('لم يتم تحديث جلسة المصادقة بعد التحقق');
  return true;
 }
 async function mfaRemovePending(factorId){
  if(!validMfaFactorId(factorId))throw Error('معرّف عامل المصادقة غير صالح');
  const token=await access();if(!token)throw Error('تسجيل الدخول مطلوب');const epoch=sessionEpoch,identity=identityEpoch;
  const payload=await request('/auth/v1/factors',{token});
  if(epoch!==sessionEpoch||identity!==identityEpoch||token!==session?.access_token)throw Error('تغيرت جلسة الدخول. أعد المحاولة.');
  const all=Array.isArray(payload?.all)?payload.all:[...(Array.isArray(payload?.totp)?payload.totp:[])];
  const factor=all.find(item=>item?.id===factorId&&item?.factor_type==='totp');
  if(!factor||factor.status!=='unverified')throw Error('لا يمكن إزالة عامل مصادقة غير معروف أو موثّق من هذه الشاشة');
  const result=await request('/auth/v1/factors/'+encodeURIComponent(factorId),{method:'DELETE',token});
  if(epoch!==sessionEpoch||identity!==identityEpoch||token!==session?.access_token)throw Error('تغيرت جلسة الدخول. أعد المحاولة.');
  return result;
 }

 async function sendStartupDiagnostics(events){
  if(!Array.isArray(events)||!events.length)return false;
  const normalized=events.slice(0,15).map(row=>({
   id:typeof row?.id==='string'?row.id.slice(0,64):undefined,
   at:row?.at,
   type:String(row?.type||'client-error').slice(0,64),
   role:String(row?.role||'unknown').slice(0,16),
   page:String(row?.page||'/').slice(0,120),
   ...(row?.message?{message:String(row.message).slice(0,240)}:{}),
   ...(row?.resource?{resource:String(row.resource).slice(0,160)}:{}),
   ...(row?.endpoint?{endpoint:String(row.endpoint).split('?')[0].slice(0,120)}:{}),
   ...(Number.isFinite(Number(row?.status))?{status:Number(row.status)}:{}),
   ...(Number.isFinite(Number(row?.elapsedMs??row?.durationMs))?{elapsedMs:Number(row.elapsedMs??row.durationMs)}:{})
  }));
  const signal=typeof AbortSignal!=='undefined'&&AbortSignal.timeout?AbortSignal.timeout(3500):undefined;
  const response=await fetch(url+'/functions/v1/nargis-startup-diagnostics-v1',{
   method:'POST',headers:{apikey:key,'Content-Type':'application/json'},
   body:JSON.stringify({events:normalized}),...(signal?{signal}:{})
  });
  if(!response.ok)throw Error('central diagnostics unavailable');
  return true;
 }

 return {rest,rpc,adEvent,searchInterest,noticeImageUrl,uploadNoticeImage,user,sessionUser,identityKey:requestIdentity,cached:path=>requestCache.get(nargisRequestCacheKey(requestIdentity(),path,'public'))?.value,googleEnabled,signInGoogle,signIn,signUp,signOut,resendConfirmation,recover,recoveryUser,completeRecovery,cancelRecovery,hasSession:()=>!!session,mfaFactors,mfaAdminState,mfaEnroll,mfaChallenge,mfaVerify,mfaRemovePending,sendStartupDiagnostics};
})();


if(typeof window!=='undefined'){
 const sentKey='nargis-startup-diagnostics-sent-v1';
 let pendingStartupEvents=[],startupFlushTimer=null,startupFlushPromise=null,startupRetryDelay=1500;
 async function flushStartupDiagnostics(){
  if(startupFlushPromise)return startupFlushPromise;
  const savedSent=(()=>{try{return JSON.parse(localStorage.getItem(sentKey)||'[]')}catch{return []}})();
  const sent=new Set(Array.isArray(savedSent)?savedSent:[]);
  const rows=pendingStartupEvents.splice(0,15).filter(row=>row&&typeof row==='object'&&!sent.has(String(row.id||'')));
  if(!rows.length)return;
  startupFlushPromise=api.sendStartupDiagnostics(rows).then(()=>{
   for(const row of rows)if(row.id)sent.add(String(row.id));
   try{localStorage.setItem(sentKey,JSON.stringify([...sent].slice(-90)))}catch{}
   startupRetryDelay=1500;
  }).catch(()=>{
   pendingStartupEvents.unshift(...rows);
   startupRetryDelay=Math.min(startupRetryDelay*2,60000);
  }).finally(()=>{
   startupFlushPromise=null;
   if(pendingStartupEvents.length)startupFlushTimer=setTimeout(flushStartupDiagnostics,startupRetryDelay);
  });
  return startupFlushPromise;
 }
 function queueStartupDiagnostics(rows){
  if(!Array.isArray(rows))rows=[rows];
  if(!rows.length)return;
  pendingStartupEvents.push(...rows.slice(0,30));
  if(pendingStartupEvents.length>60)pendingStartupEvents.splice(0,pendingStartupEvents.length-60);
  if(startupFlushTimer)clearTimeout(startupFlushTimer);
  startupFlushTimer=setTimeout(flushStartupDiagnostics,startupRetryDelay>1500?startupRetryDelay:500);
 }
 window.nargisSendStartupDiagnostics=queueStartupDiagnostics;
 if(typeof window.addEventListener==='function')window.addEventListener('nargis-startup-diagnostic',event=>queueStartupDiagnostics(event.detail));
 try{queueStartupDiagnostics((window.nargisGetStartupDiagnostics?.()||[]).slice(-15))}catch{}
 window.nargisIdentityKey=()=>api.identityKey();
 window.nargisRequestErrorMessage=nargisRequestErrorMessage;
 window.nargisAdminMfaState=()=>api.mfaAdminState();
 window.nargisAdminMfaChallenge=id=>api.mfaChallenge(id);
 window.nargisAdminMfaVerify=(id,challengeId,code)=>api.mfaVerify(id,challengeId,code);
 // Auth-only session check; an expired token may use the existing Auth refresh flow.
 window.nargisMerchantSessionCheck=async()=>Boolean(await api.sessionUser({timeoutMs:10000,diagnosticScope:'merchant-shell-auth'}));
 window.nargisRequestDiagnostics=()=>[...(window.__NARGIS_REQUEST_DIAGNOSTICS__||[])];
 const validRatingId=id=>typeof id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
 const ratingSummaryCache=new Map(),ratingSummaryInflight=new Map(),ratingSummaryTtlMs=60000;let ratingSummaryEpoch=0;
 const ratingSummaryAbortError=()=>{const error=new Error('Request cancelled');error.name='AbortError';error.code='NARGIS_ABORTED';return error;};
 window.nargisRatingSummaries=async (ids,{signal}={})=>{
  if(signal?.aborted)throw ratingSummaryAbortError();
  const list=[...new Set(ids.filter(validRatingId))].sort().slice(0,30);
  if(!list.length)return {};
  const key=list.join(','),cached=ratingSummaryCache.get(key);
  if(cached&&Date.now()-cached.at<ratingSummaryTtlMs)return cached.value;
  let entry=ratingSummaryInflight.get(key);
  if(entry&&entry.controller.signal.aborted&&!entry.settled){if(ratingSummaryInflight.get(key)===entry)ratingSummaryInflight.delete(key);entry=null;}
  if(!entry){
   const controller=new AbortController(),epoch=ratingSummaryEpoch;
   entry={controller,consumers:new Set(),settled:false,promise:null};
   entry.promise=(async()=>{
    const rows=await api.rest('rpc/business_rating_summaries',{p_business_ids:'{'+list.join(',')+'}'},{public:true,timeoutMs:4500,signal:controller.signal});
    if(controller.signal.aborted)throw ratingSummaryAbortError();
    const value=Object.fromEntries((Array.isArray(rows)?rows:[]).filter(x=>list.includes(x.business_id)).map(x=>[x.business_id,{average:Number(x.average_stars)||0,count:Number(x.rating_count)||0}]));
    if(epoch===ratingSummaryEpoch&&!controller.signal.aborted){ratingSummaryCache.set(key,{at:Date.now(),value});while(ratingSummaryCache.size>30)ratingSummaryCache.delete(ratingSummaryCache.keys().next().value);}
    return value;
   })().finally(()=>{entry.settled=true;if(ratingSummaryInflight.get(key)===entry)ratingSummaryInflight.delete(key);});
   ratingSummaryInflight.set(key,entry);
  }
  const token={};entry.consumers.add(token);
  return new Promise((resolve,reject)=>{
   let finished=false;
   const finish=()=>{if(finished)return;finished=true;entry.consumers.delete(token);signal?.removeEventListener('abort',onAbort);};
   const onAbort=()=>{finish();reject(ratingSummaryAbortError());if(!entry.settled&&entry.consumers.size===0)entry.controller.abort();};
   signal?.addEventListener('abort',onAbort,{once:true});
   if(signal?.aborted){onAbort();return;}
   entry.promise.then(value=>{if(finished)return;finish();resolve(value);},error=>{if(finished)return;finish();reject(error);});
  });
 };
 window.nargisSubmitRating=async (id,stars,reason)=>{
  if(!validRatingId(id)||!Number.isInteger(stars)||stars<1||stars>5||typeof reason!=='string'||reason.trim().length>500||(reason.trim().length>0&&reason.trim().length<3))throw Error('التعليق اختياري، ولو هتكتب تعليق اكتب من 3 إلى 500 حرف.');
  if(!api.hasSession())return 'signed-out';
  try{const saved=await api.rpc('submit_business_rating',{p_business_id:id,p_stars:stars,p_reason:reason.trim()});if(saved!==true)throw Error('تعذر حفظ التقييم.')}catch(error){const detail=String(error?.message||'');if(error?.code==='23505'||detail.toLowerCase().includes('rating already submitted'))throw Error('سبق لك تقييم هذا النشاط. التقييم مرة واحدة لكل نشاط.');throw error;}
  ratingSummaryEpoch++;ratingSummaryCache.clear();
  for(const entry of ratingSummaryInflight.values())entry.controller.abort();
  ratingSummaryInflight.clear();
  if(typeof window.dispatchEvent==='function'&&typeof Event==='function')window.dispatchEvent(new Event('nargis-rating-summaries-invalidated'));
  return 'saved';
 };
 window.nargisRatingFeedback=async (id,offset=0,{signal}={})=>{
  if(id!==null&&!validRatingId(id))throw Error('نشاط غير صالح');
  if(!api.hasSession())return {state:'signed-out',rows:[]};
  const rows=await api.rpc('business_rating_feedback',{p_business_id:id,p_offset:Math.max(0,Math.min(10000,Number(offset)||0))},{timeoutMs:6500,...(signal?{signal}:{})});
  return {state:'ready',rows:Array.isArray(rows)?rows:[]};
 };
 window.nargisReplyRating=async (businessId,reviewerId,reply)=>{
  if(!validRatingId(businessId)||!validRatingId(reviewerId)||typeof reply!=='string'||reply.trim().length<2||reply.trim().length>500)throw Error('الرد غير صالح');
  if(!api.hasSession())return 'signed-out';
  if(await api.rpc('reply_business_rating',{p_business_id:businessId,p_reviewer_id:reviewerId,p_reply:reply.trim()})!==true)throw Error('تعذر حفظ الرد');
  if(typeof window.dispatchEvent==='function'&&typeof CustomEvent==='function')window.dispatchEvent(new CustomEvent('nargis-public-rating-comments-invalidated',{detail:{businessId}}));
  return 'saved';
 };
 window.nargisModerateRating=async (businessId,reviewerId,status)=>{
  if(!validRatingId(businessId)||!validRatingId(reviewerId)||!['approved','rejected'].includes(status))throw Error('قرار المراجعة غير صالح');
  if(!api.hasSession())return 'signed-out';
  if(await api.rpc('moderate_business_rating',{p_business_id:businessId,p_reviewer_id:reviewerId,p_status:status})!==true)throw Error('تعذر حفظ قرار المراجعة');
  if(typeof window.dispatchEvent==='function'&&typeof CustomEvent==='function')window.dispatchEvent(new CustomEvent('nargis-public-rating-comments-invalidated',{detail:{businessId}}));
  return 'saved';
 };
 window.nargisRatingQualityMetrics=async (businessId,{signal}={})=>{
  if(businessId!==null&&!validRatingId(businessId))throw Error('نشاط غير صالح');
  if(!api.hasSession())return {state:'signed-out',rows:[]};
  const rows=await api.rpc('business_rating_quality_metrics',{p_business_id:businessId},{timeoutMs:6500,...(signal?{signal}:{})});
  return {state:'ready',rows:Array.isArray(rows)?rows:[]};
 };
 window.nargisPublicRatingComments=async (businessId,{signal}={})=>{
  if(!validRatingId(businessId))throw Error('نشاط غير صالح');
  const rows=await api.rpc('business_rating_public_comments',{p_business_id:businessId,p_limit:20},{timeoutMs:4500,signal});
  return Array.isArray(rows)?rows:[];
 };
}
