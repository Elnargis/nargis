import {useEffect,useState} from 'react';

const roleHomeCache = new Map();
let roleHomeCacheEpoch = 0;
const ROLE_HOME_TIMEOUT_MS = 10000;
const ADMIN_REVIEW_TIMEOUT_MS = 10000;
const roleHomeKey = role => {
  let identity = 'anon';
  try { identity = window.nargisIdentityKey?.() || identity; } catch {}
  return String(role || 'unknown') + '|' + identity;
};
function clearRoleHomeCache() { roleHomeCacheEpoch++; roleHomeCache.clear(); }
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
    const invalidate=()=>{roleHomeCache.delete(key);setReload(x=>x+1)};
    window.addEventListener('nargis-data-cache-invalidated',invalidate);
    window.addEventListener('nargis-auth-changed',invalidate);
    return()=>{window.removeEventListener('nargis-data-cache-invalidated',invalidate);window.removeEventListener('nargis-auth-changed',invalidate)};
  },[role]);
  useEffect(()=>{
    if(!active||!ready)return;
    const key=roleHomeKey(role),cached=roleHomeCache.get(key);
    if(typeof window.nargisRoleHomeFeed!=='function'){setFeed({state:'error',message:'تعذر تهيئة مصدر بيانات لوحة النشاط. حدّث التطبيق ثم حاول مرة أخرى.'});return;}
    if(cached)setFeed(cached.value);else setFeed({state:'loading'});
    let cancelled=false,timer;const epoch=roleHomeCacheEpoch,controller=new AbortController();
    const timeoutMs=10000;
    const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();const error=new Error('FEED_TIMEOUT');error.code='FEED_TIMEOUT';reject(error);},timeoutMs);});
    Promise.race([Promise.resolve().then(()=>window.nargisRoleHomeFeed(role,{signal:controller.signal})),timeout]).then(result=>{
      if((role==='control'||role==='business')&&epoch===roleHomeCacheEpoch&&result?.state==='ready')roleHomeCache.set(key,{at:Date.now(),value:result});
      if(!cancelled)setFeed(result);
    }).catch(error=>{
      if(cancelled||error?.name==='AbortError'||error?.code==='NARGIS_ABORTED')return;
      if(!cancelled&&!cached){
        const code=String(error?.code||error?.message||'');
        const status=Number(error?.status||0);
        const message=code==='FEED_TIMEOUT'||code==='NARGIS_TIMEOUT'
          ?'انتهت مهلة تحميل لوحة النشاط بعد 10 ثوانٍ. تحقق من الاتصال ثم أعد المحاولة.'
          :code==='NARGIS_NETWORK'
            ?'تعذر الاتصال بالخادم. تحقق من اتصال الإنترنت ثم أعد المحاولة.'
            :status===401
              ?'انتهت جلسة الدخول. سجّل الدخول مرة أخرى ثم أعد المحاولة.'
              :status===403
                ?'الحساب لا يملك صلاحية قراءة بيانات لوحة النشاط. تواصل مع الإدارة لمراجعة الصلاحيات.'
                :status>=500
                  ?'الخادم واجه مشكلة مؤقتة. حاول مرة أخرى بعد قليل.'
                  :status>=400
                    ?'رفض الخادم طلب لوحة النشاط (HTTP '+status+'). راجع صلاحية الحساب أو بيانات الطلب.'
                    :'تعذر تحميل بيانات لوحة النشاط لسبب غير معروف. أعد المحاولة، وإذا تكرر الخطأ راجع سجل الطلبات.';
        setFeed({state:'error',message});
      }
    }).finally(()=>clearTimeout(timer));
    return()=>{cancelled=true;clearTimeout(timer);controller.abort();};
  },[role,active,ready,reload,isAdminReview]);
  return {feed,retry:()=>{if(role==='control'||role==='business')clearRoleHomeCache();setReload(x=>x+1);}};
}

export {useRoleHomeFeed};
