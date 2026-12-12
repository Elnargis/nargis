import {useEffect,useState} from 'react';

function useRoleHomeFeed(role,active,ready) {
  const [feed,setFeed]=useState({state:'loading'});
  const [reload,setReload]=useState(0);
  useEffect(()=>{
    if(!active||!ready||typeof window.nargisRoleHomeFeed!=='function')return;
    let cancelled=false;setFeed({state:'loading'});
    window.nargisRoleHomeFeed(role).then(result=>{if(!cancelled)setFeed(result);})
      .catch(()=>{if(!cancelled)setFeed({state:'error'});});
    return()=>{cancelled=true;};
  },[role,active,ready,reload]);
  return {feed,retry:()=>setReload(x=>x+1)};
}

export {useRoleHomeFeed};
