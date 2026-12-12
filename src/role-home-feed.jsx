import {useEffect,useState} from 'react';

function useRoleHomeFeed(role,active,ready) {
  const [feed,setFeed]=useState({state:'loading'});
  const [reload,setReload]=useState(0);
  useEffect(()=>{
    if(!active||!ready||typeof window.nargisRoleHomeFeed!=='function')return;
    let cancelled=false;setFeed({state:'loading'});
    let timer;
    const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('FEED_TIMEOUT')),2800);});
    Promise.race([window.nargisRoleHomeFeed(role),timeout]).then(result=>{if(!cancelled)setFeed(result);})
      .catch(()=>{if(!cancelled)setFeed({state:'error'});}).finally(()=>clearTimeout(timer));
    return()=>{cancelled=true;};
  },[role,active,ready,reload]);
  return {feed,retry:()=>setReload(x=>x+1)};
}

export {useRoleHomeFeed};
