import {useEffect,useState} from 'react';

const roleHomeCache = new Map();
let roleHomeCacheEpoch = 0;
const ROLE_HOME_CACHE_TTL_MS = 30000;
const ROLE_HOME_TIMEOUT_MS = 8000;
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
  const [feed,setFeed]=useState(()=>{
    const cached = typeof window !== 'undefined' ? roleHomeCache.get(roleHomeKey(role)) : null;
    return cached?.value || {state:'loading'};
  });
  const [reload,setReload]=useState(0);
  useEffect(()=>{
    const key=roleHomeKey(role);
    const invalidate=()=>{roleHomeCache.delete(key);setReload(x=>x+1)};
    window.addEventListener('nargis-data-cache-invalidated',invalidate);
    window.addEventListener('nargis-auth-changed',invalidate);
    return()=>{window.removeEventListener('nargis-data-cache-invalidated',invalidate);window.removeEventListener('nargis-auth-changed',invalidate)};
  },[role]);
  useEffect(()=>{
    if(!active||!ready)return;
    const key=roleHomeKey(role),cached=roleHomeCache.get(key);
    if(typeof window.nargisRoleHomeFeed!=='function'){setFeed({state:'error'});return;}
    if(cached){
      setFeed(cached.value);
      if(Date.now()-cached.at<ROLE_HOME_CACHE_TTL_MS)return;
    }else setFeed({state:'loading'});
    let cancelled=false,timer;const epoch=roleHomeCacheEpoch;
    const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('FEED_TIMEOUT')),ROLE_HOME_TIMEOUT_MS);});
    Promise.race([Promise.resolve().then(()=>window.nargisRoleHomeFeed(role)),timeout]).then(result=>{
      if(epoch===roleHomeCacheEpoch&&result?.state==='ready')roleHomeCache.set(key,{at:Date.now(),value:result});
      if(!cancelled)setFeed(result);
    }).catch(()=>{
      if(!cancelled&&!cached)setFeed({state:'error'});
    }).finally(()=>clearTimeout(timer));
    return()=>{cancelled=true;clearTimeout(timer);};
  },[role,active,ready,reload]);
  return {feed,retry:()=>{clearRoleHomeCache();setReload(x=>x+1);}};
}

export {useRoleHomeFeed};
