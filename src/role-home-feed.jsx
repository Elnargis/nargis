import {useEffect,useState} from 'react';

const roleHomeCache = new Map();
let roleHomeCacheEpoch = 0;
const ROLE_HOME_CACHE_TTL_MS = 30000;
const ROLE_HOME_TIMEOUT_MS = 2800;
const ADMIN_REVIEW_TIMEOUT_MS = 8000;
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
    if(!isAdminReview)return;
    const key=roleHomeKey(role);
    const invalidate=()=>{roleHomeCache.delete(key);setReload(x=>x+1)};
    window.addEventListener('nargis-data-cache-invalidated',invalidate);
    window.addEventListener('nargis-auth-changed',invalidate);
    return()=>{window.removeEventListener('nargis-data-cache-invalidated',invalidate);window.removeEventListener('nargis-auth-changed',invalidate)};
  },[role,isAdminReview]);
  useEffect(()=>{
    if(!active||!ready)return;
    const key=roleHomeKey(role),cached=isAdminReview?roleHomeCache.get(key):null;
    if(typeof window.nargisRoleHomeFeed!=='function'){setFeed({state:'error'});return;}
    if(isAdminReview&&cached){
      setFeed(cached.value);
      if(Date.now()-cached.at<ROLE_HOME_CACHE_TTL_MS)return;
    }else setFeed({state:'loading'});
    let cancelled=false,timer;const epoch=roleHomeCacheEpoch;
    const timeoutMs=isAdminReview?ADMIN_REVIEW_TIMEOUT_MS:ROLE_HOME_TIMEOUT_MS;
    const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('FEED_TIMEOUT')),timeoutMs);});
    Promise.race([Promise.resolve().then(()=>window.nargisRoleHomeFeed(role)),timeout]).then(result=>{
      if(isAdminReview&&epoch===roleHomeCacheEpoch&&result?.state==='ready')roleHomeCache.set(key,{at:Date.now(),value:result});
      if(!cancelled)setFeed(result);
    }).catch(()=>{
      if(!cancelled&&(!isAdminReview||!cached))setFeed({state:'error'});
    }).finally(()=>clearTimeout(timer));
    return()=>{cancelled=true;clearTimeout(timer);};
  },[role,active,ready,reload,isAdminReview]);
  return {feed,retry:()=>{if(isAdminReview)clearRoleHomeCache();setReload(x=>x+1);}};
}

export {useRoleHomeFeed};
