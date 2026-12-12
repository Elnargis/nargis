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
const api=(()=>{
 const url='https://bgvexegmjzzwjnovikqx.supabase.co',key='sb_publishable_BSDwTgInsTY6Y4vLm6Cm_g_h4esrJkh',sessionKey='nargis-session-v2';
 let session=null,refreshing=null,sessionEpoch=0,identityEpoch=0,recoveryToken=null,authAttempt=0;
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
 function save(s){const changed=Boolean(session)!==Boolean(s)||session?.user?.id!==s?.user?.id;sessionEpoch++;if(changed)identityEpoch++;session=s;try{if(s)localStorage.setItem(sessionKey,JSON.stringify(s));else localStorage.removeItem(sessionKey)}catch{}if(changed&&typeof window!=='undefined'&&typeof window.dispatchEvent==='function'&&typeof Event==='function')window.dispatchEvent(new Event('nargis-auth-changed'));}
 async function request(path,{method='GET',body,token,prefer}={}){const headers={apikey:key,Accept:'application/json'};if(token)headers.Authorization='Bearer '+token;if(body!==undefined)headers['Content-Type']='application/json';if(prefer)headers.Prefer=prefer;let r,raw;try{r=await fetch(url+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',...(typeof AbortSignal!=='undefined'&&AbortSignal.timeout?{signal:AbortSignal.timeout(15000)}:{})});raw=await r.text();}catch(error){const e=new Error(method==='GET'?'تعذر الاتصال. تحقق من الإنترنت وحاول مرة أخرى.':'تعذر تأكيد نتيجة العملية. تحقق من حالتها قبل إعادة المحاولة.');e.code=error?.name==='TimeoutError'?'NARGIS_TIMEOUT':'NARGIS_NETWORK';throw e;}let data=null;try{data=raw?JSON.parse(raw):null}catch{if(r.ok){const e=new Error('استجابة غير صالحة من الخادم. تحقق من حالة العملية.');e.code='NARGIS_BAD_RESPONSE';throw e;}}if(!r.ok){const e=new Error('تعذر إتمام العملية ('+r.status+')');e.status=r.status;e.code=typeof data?.error_code==='string'?data.error_code:typeof data?.code==='string'?data.code:'';if(data?.message==='daily write limit exceeded')e.message='تم بلوغ الحد اليومي للنشر. حاول مرة أخرى غدًا.';throw e}return data;}
 function accept(s){if(!s?.access_token||!s?.refresh_token)return false;save({access_token:s.access_token,refresh_token:s.refresh_token,expires_at:s.expires_at||Math.floor(Date.now()/1000)+(s.expires_in||3600),user:s.user});return true}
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
 async function access(){
  if(googleReturn)await googleReturn;
  if(!session)return null;if(session.expires_at>Date.now()/1000+60)return session.access_token;
  const epoch=sessionEpoch;if(refreshing?.epoch===epoch)return refreshing.promise;
  const task={epoch,promise:null},refreshToken=session.refresh_token;refreshing=task;
  task.promise=(async()=>{try{const s=await request('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:refreshToken}});if(epoch!==sessionEpoch)return null;if(!accept(s))throw Error('invalid session');return session.access_token}catch(e){if(epoch===sessionEpoch&&(e.status===400||e.status===401||e.status===403))save(null);throw e}finally{if(refreshing===task)refreshing=null}})();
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
 async function user(){const token=await access();if(!token||token!==session?.access_token)return null;const epoch=sessionEpoch;try{const u=await request('/auth/v1/user',{token});return epoch===sessionEpoch?u:null}catch(e){if(e.status===401||e.status===403){if(epoch===sessionEpoch)save(null);return null}throw e}}
 async function signOut(){
 const attempt=++authAttempt,identity=identityEpoch;
 const stillCurrent=()=>attempt===authAttempt&&identity===identityEpoch;
 try{sessionStorage.removeItem(googleKey)}catch{}
 if(typeof window!=='undefined'&&typeof window.nargisDisablePush==='function'){
  let timer;
  try{await Promise.race([window.nargisDisablePush(stillCurrent),new Promise(resolve=>{timer=setTimeout(resolve,4000)})])}catch{}finally{clearTimeout(timer)}
 }
 // A slow push shutdown must never clear or revoke a newer login.
 if(!stillCurrent())return;
 const token=session?.access_token;save(null);
 if(token)await request('/auth/v1/logout?scope=local',{method:'POST',token});
}
 async function scopedResponse(path,options){const epoch=identityEpoch;try{const result=await request(path,options);if(epoch!==identityEpoch)throw Error('تغيرت جلسة الدخول. أعد المحاولة.');return result}catch(error){if(epoch!==identityEpoch)throw Error('تغيرت جلسة الدخول. أعد المحاولة.');throw error}}
 async function rest(table,params={},options={}){if(!/^(?:rpc\/)?[a-z_][a-z0-9_]*$/.test(table))throw Error('مسار بيانات غير صالح.');if(['POST','PATCH','PUT'].includes(options.method))nargisValidatePublicWrite(table,options.body);const q=new URLSearchParams(params),hadSession=!!session,token=await access();assertCurrentToken(hadSession,token,(options.method||'GET')!=='GET');return scopedResponse('/rest/v1/'+table+'?'+q,{...options,token});}
 async function rpc(name,body){if(!/^[a-z_][a-z0-9_]*$/.test(name))throw Error('invalid rpc');const hadSession=!!session,token=await access();assertCurrentToken(hadSession,token,true);return scopedResponse('/rest/v1/rpc/'+name,{method:'POST',body,token})}
 async function adEvent(body){const hadSession=!!session,token=await access();assertCurrentToken(hadSession,token);return scopedResponse('/rest/v1/rpc/record_smart_ad_v1',{method:'POST',body,token});}
 async function searchInterest(body){const hadSession=!!session,token=await access();assertCurrentToken(hadSession,token);return scopedResponse('/rest/v1/rpc/record_search_interest_v2',{method:'POST',body,token});}
 function noticeImageUrl(path){return typeof path==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/i.test(path)?url+'/storage/v1/object/public/nargis-notice-images-v2/'+path:'';}
 async function uploadNoticeImage(path,file){if(!noticeImageUrl(path)||!file||file.size>204800||!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('invalid image');const epoch=identityEpoch,hadSession=!!session,token=await access();assertCurrentToken(hadSession,token,true);const r=await fetch(url+'/storage/v1/object/nargis-notice-images-v2/'+path,{method:'POST',headers:{apikey:key,Authorization:'Bearer '+token,'Content-Type':file.type,'Cache-Control':'max-age=86400','x-upsert':'false'},body:file,signal:AbortSignal.timeout(20000)});if(!r.ok||epoch!==identityEpoch)throw Error('تعذر رفع الصورة');return true;}
 return {rest,rpc,adEvent,searchInterest,noticeImageUrl,uploadNoticeImage,user,googleEnabled,signInGoogle,signIn,signUp,signOut,resendConfirmation,recover,recoveryUser,completeRecovery,cancelRecovery,hasSession:()=>!!session};
})();


if(typeof window!=='undefined'){
 const validRatingId=id=>typeof id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
 window.nargisRatingSummaries=async ids=>{
  const list=[...new Set(ids.filter(validRatingId))].slice(0,30);
  if(!list.length)return {};
  const rows=await api.rest('rpc/business_rating_summaries',{p_business_ids:'{'+list.join(',')+'}'});
  return Object.fromEntries((Array.isArray(rows)?rows:[]).filter(x=>list.includes(x.business_id)).map(x=>[x.business_id,{average:Number(x.average_stars)||0,count:Number(x.rating_count)||0}]));
 };
 window.nargisSubmitRating=async (id,stars,reason)=>{
  if(!validRatingId(id)||!Number.isInteger(stars)||stars<1||stars>5||typeof reason!=='string'||reason.trim().length>500)throw Error('أكمل التقييم وسبب التقييم.');
  if(!api.hasSession())return 'signed-out';
  if(await api.rpc('submit_business_rating',{p_business_id:id,p_stars:stars,p_reason:reason.trim()})!==true)throw Error('تعذر حفظ التقييم.');
  return 'saved';
 };
 window.nargisRatingFeedback=async (id,offset=0)=>{
  if(id!==null&&!validRatingId(id))throw Error('نشاط غير صالح');
  if(!api.hasSession())return {state:'signed-out',rows:[]};
  const rows=await api.rpc('business_rating_feedback',{p_business_id:id,p_offset:Math.max(0,Math.min(10000,Number(offset)||0))});
  return {state:'ready',rows:Array.isArray(rows)?rows:[]};
 };
 window.nargisReplyRating=async (businessId,reviewerId,reply)=>{
  if(!validRatingId(businessId)||!validRatingId(reviewerId)||typeof reply!=='string'||reply.trim().length<2||reply.trim().length>500)throw Error('الرد غير صالح');
  if(!api.hasSession())return 'signed-out';
  if(await api.rpc('reply_business_rating',{p_business_id:businessId,p_reviewer_id:reviewerId,p_reply:reply.trim()})!==true)throw Error('تعذر حفظ الرد');
  return 'saved';
 };
 window.nargisModerateRating=async (businessId,reviewerId,status)=>{
  if(!validRatingId(businessId)||!validRatingId(reviewerId)||!['approved','rejected'].includes(status))throw Error('قرار المراجعة غير صالح');
  if(!api.hasSession())return 'signed-out';
  if(await api.rpc('moderate_business_rating',{p_business_id:businessId,p_reviewer_id:reviewerId,p_status:status})!==true)throw Error('تعذر حفظ قرار المراجعة');
  return 'saved';
 };
 window.nargisRatingQualityMetrics=async businessId=>{
  if(businessId!==null&&!validRatingId(businessId))throw Error('نشاط غير صالح');
  if(!api.hasSession())return {state:'signed-out',rows:[]};
  const rows=await api.rpc('business_rating_quality_metrics',{p_business_id:businessId});
  return {state:'ready',rows:Array.isArray(rows)?rows:[]};
 };
 window.nargisPublicRatingComments=async businessId=>{
  if(!validRatingId(businessId))throw Error('نشاط غير صالح');
  const rows=await api.rpc('business_rating_public_comments',{p_business_id:businessId,p_limit:20});
  return Array.isArray(rows)?rows:[];
 };
}
