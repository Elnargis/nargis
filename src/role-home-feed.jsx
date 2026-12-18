import {useEffect,useState} from 'react';

const roleHomeCache = new Map();
const roleHomeCacheEpoch = {control:0,business:0};
const ROLE_HOME_TIMEOUT_MS = 22000;
const ADMIN_REVIEW_TIMEOUT_MS = 10000;
const controlQueueEndpoints = new Set([
  '/rest/v1/businesses',
  '/rest/v1/catalog_items',
  '/rest/v1/offers',
  '/rest/v1/community_posts',
  '/rest/v1/request_replies',
  '/rest/v1/business_verifications',
  '/rest/v1/rpc/submit_verification',
  '/rest/v1/reports',
  '/rest/v1/loyalty_programs',
  '/rest/v1/group_campaigns',
  '/rest/v1/entity_photos',
  '/rest/v1/moderation_appeals',
  '/rest/v1/account_requests',
  '/rest/v1/admin_members'
]);
const businessHomeEndpoints = new Set(['/rest/v1/profiles','/rest/v1/businesses']);
function roleHomeAffected(role,endpoint) {
  if(!endpoint)return true;
  if(role==='business')return businessHomeEndpoints.has(endpoint);
  if(role==='control')return controlQueueEndpoints.has(endpoint);
  return false;
}
const roleHomeKey = role => {
  let identity = 'anon';
  try { identity = window.nargisIdentityKey?.() || identity; } catch {}
  return String(role || 'unknown') + '|' + identity;
};
function clearRoleHomeCache(event) {
  const endpoint=event?.detail?.endpoint;
  for(const role of ['control','business']){
    if(!roleHomeAffected(role,endpoint))continue;
    roleHomeCacheEpoch[role]++;
    for(const key of roleHomeCache.keys())if(key.startsWith(role+'|'))roleHomeCache.delete(key);
  }
}
function clearRoleHomeCacheForRole(role) {
  if(role!=='control'&&role!=='business')return;
  roleHomeCacheEpoch[role]++;
  for(const key of roleHomeCache.keys())if(key.startsWith(role+'|'))roleHomeCache.delete(key);
}
if (typeof window !== 'undefined') {
  window.addEventListener('nargis-auth-changed', clearRoleHomeCache);
  window.addEventListener('nargis-data-cache-invalidated', clearRoleHomeCache);
}

function useRoleHomeFeed(role,active,ready) {
  const isAdminReview = role === 'control';
  const [feed,setFeed]=useState(()=>{
    const cached = isAdminReview && typeof window !== 'undefined' ? roleHomeCache.get(roleHomeKey(role)) : null;
    return cached?.value || {state:'loading'};
  });
  const [reload,setReload]=useState(0);
  useEffect(()=>{
    if(role!=='control'&&role!=='business')return;
    const key=roleHomeKey(role);
    const invalidate=event=>{
      if(!roleHomeAffected(role,event?.detail?.endpoint))return;
      roleHomeCache.delete(key);
      setReload(x=>x+1);
    };
    window.addEventListener('nargis-data-cache-invalidated',invalidate);
    window.addEventListener('nargis-auth-changed',invalidate);
    return()=>{window.removeEventListener('nargis-data-cache-invalidated',invalidate);window.removeEventListener('nargis-auth-changed',invalidate)};
  },[role]);
  useEffect(()=>{
    if(!active||!ready)return;
    const key=roleHomeKey(role),cached=roleHomeCache.get(key);
    if(typeof window.nargisRoleHomeFeed!=='function'){setFeed({state:'error'});return;}
    if(cached)setFeed(cached.value);else setFeed({state:'loading'});
    let cancelled=false,timer;const epoch=roleHomeCacheEpoch[role]||0,controller=new AbortController();
    const timeoutMs=isAdminReview?ADMIN_REVIEW_TIMEOUT_MS:ROLE_HOME_TIMEOUT_MS;
    const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(new Error('FEED_TIMEOUT'));},timeoutMs);});
    Promise.race([Promise.resolve().then(()=>window.nargisRoleHomeFeed(role,{signal:controller.signal})),timeout]).then(result=>{
      if(cancelled||epoch!==roleHomeCacheEpoch[role])return;
      if((role==='control'||role==='business')&&result?.state==='ready')roleHomeCache.set(key,{at:Date.now(),value:result});
      setFeed(result);
    }).catch(error=>{
      if(cancelled||epoch!==roleHomeCacheEpoch[role]||error?.name==='AbortError'||error?.code==='NARGIS_ABORTED')return;
      if(!cancelled&&!cached){
        const code=String(error?.code||error?.message||'');
        const status=Number(error?.status||0);
        const message=code==='FEED_TIMEOUT'||code==='NARGIS_TIMEOUT'
          ?'استغرق الاتصال وقتًا أطول من المتوقع.'
          :code==='NARGIS_NETWORK'
            ?'تعذر الاتصال بالخادم. تحقق من الإنترنت.'
            :status>=500
              ?'الخادم واجه مشكلة مؤقتة. حاول بعد قليل.'
              :status===401||status===403
                ?'انتهت صلاحية الجلسة أو لا تملك صلاحية الوصول.'
                :'تعذر تحميل البيانات من الخادم.';
        setFeed({state:'error',message});
      }
    }).finally(()=>clearTimeout(timer));
    return()=>{cancelled=true;clearTimeout(timer);controller.abort();};
  },[role,active,ready,reload,isAdminReview]);
  return {feed,retry:()=>{clearRoleHomeCacheForRole(role);setReload(x=>x+1);}};
}

export {useRoleHomeFeed};
