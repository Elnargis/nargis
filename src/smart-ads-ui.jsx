import React,{useEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {campaignHref,selectAds,inferTopics} from './ads-engine-v1.js';
const mimeTypes=new Set(['image/jpeg','image/png','image/webp','image/gif','video/mp4']);
const catalogue=new Map(),recorded=new Set(),seen=new Map(),searchRecorded=new Set();
let nonce='';try{nonce=sessionStorage.getItem('nargis-ad-session-v1')||crypto.randomUUID();sessionStorage.setItem('nargis-ad-session-v1',nonce);}catch{try{nonce=crypto.randomUUID()}catch{nonce=''}}
function record(campaign,placement,event){if(!nonce)return;const key=new Date().toLocaleDateString('en-CA',{timeZone:'Africa/Cairo'})+':'+campaign.id+':'+placement+':'+event;if(recorded.has(key))return;recorded.add(key);if(event==='impression')seen.set(campaign.id,(seen.get(campaign.id)||0)+1);Promise.resolve().then(()=>window.nargisRecordSmartAd(campaign.id,placement,event,nonce)).catch(()=>{});}

const currentArea=()=>document.getElementById('region')?.value||'all';
export function recordSearchInterest(query){
 if(!nonce||typeof window.nargisRecordSearchInterest!=='function')return;
 const area=currentArea(),day=new Date().toLocaleDateString('en-CA',{timeZone:'Africa/Cairo'});
 if(!['all','n1','n2'].includes(area))return;
 const topics=inferTopics(query).slice(0,3).filter(t=>!searchRecorded.has(day+':'+area+':'+t));
 if(!topics.length)return;
 for(const t of topics)searchRecorded.add(day+':'+area+':'+t);
 Promise.resolve().then(()=>window.nargisRecordSearchInterest(topics,area,nonce)).catch(()=>{});
}
function smartAdAbortError(){const error=new Error('Request cancelled');error.name='AbortError';error.code='NARGIS_ABORTED';return error;}
function readCatalogue(ids,identity,signal){
 if(signal?.aborted)return Promise.reject(smartAdAbortError());
 const key=identity+'|'+ids.join(',');
 let entry=catalogue.get(key);
 if(entry&&entry.controller.signal.aborted&&!entry.settled){if(catalogue.get(key)===entry)catalogue.delete(key);entry=null;}
 if(entry&&entry.settled&&Date.now()-entry.time>=60000){if(catalogue.get(key)===entry)catalogue.delete(key);entry=null;}
 if(!entry){
  const controller=new AbortController();
  entry={time:Date.now(),controller,consumers:new Set(),settled:false,promise:null};
  entry.promise=Promise.resolve().then(()=>window.nargisSmartAdList(ids,{signal:controller.signal})).then(rows=>{entry.settled=true;return rows;}).catch(error=>{entry.settled=true;if(catalogue.get(key)===entry)catalogue.delete(key);throw error;});
  catalogue.set(key,entry);
  while(catalogue.size>12){const removable=[...catalogue].find(([,value])=>value.settled||value.consumers.size===0);if(!removable)break;catalogue.delete(removable[0]);}
 }
 if(entry.settled)return entry.promise;
 const token={};entry.consumers.add(token);
 return new Promise((resolve,reject)=>{
  let finished=false;
  const finish=()=>{if(finished)return;finished=true;entry.consumers.delete(token);signal?.removeEventListener('abort',onAbort);};
  const onAbort=()=>{finish();reject(smartAdAbortError());if(!entry.settled&&entry.consumers.size===0)entry.controller.abort();};
  signal?.addEventListener('abort',onAbort,{once:true});
  if(signal?.aborted){onAbort();return;}
  entry.promise.then(value=>{if(finished)return;finish();resolve(value);},error=>{if(finished)return;finish();reject(error);});
 });
}
if(typeof window!=='undefined')window.addEventListener('nargis-auth-changed',()=>catalogue.clear());
export function useSmartPlacements(ready,ids,context){
 const key=ids.join(','),[data,setData]=useState({key:'',state:'loading',rows:[]}),[clock,setClock]=useState(Date.now()),[authRevision,setAuthRevision]=useState(0);
 const identity=window.nargisIdentityKey?.()||'anon';
 useEffect(()=>{const changed=()=>{catalogue.clear();setData({key:'',state:'loading',rows:[]});setAuthRevision(x=>x+1);};window.addEventListener('nargis-auth-changed',changed);return()=>window.removeEventListener('nargis-auth-changed',changed);},[]);
 useEffect(()=>{
  if(!ready||!key)return;
  let active=true,loading=false;
  const controller=new AbortController();
  const refresh=()=>{if(!active||loading)return;loading=true;readCatalogue(ids,identity,controller.signal).then(rows=>{if(active&&identity===(window.nargisIdentityKey?.()||'anon'))setData({key,state:'ready',rows:rows.filter(campaignHref).map(row=>({...row,session_impressions:seen.get(row.id)||0}))});}).catch(error=>{if(active&&error?.name!=='AbortError'&&error?.code!=='NARGIS_ABORTED'&&identity===(window.nargisIdentityKey?.()||'anon'))setData({key,state:'error',rows:[]});}).finally(()=>{loading=false});};
  refresh();
  const tick=setInterval(()=>{if(!document.hidden)setClock(Date.now());},15000);
  const refreshTimer=setInterval(()=>{if(!document.hidden)refresh();},60000);
  return()=>{active=false;controller.abort();clearInterval(tick);clearInterval(refreshTimer)};
 },[ready,key,identity,authRevision]);
 const valid=ready&&data.key===key;
 return {state:valid?data.state:'loading',ads:valid?selectAds(data.rows,ids,{area:currentArea(),rotationSeed:nonce,...context},Math.max(clock,Date.now())):{}};
}
function mediaSrc(media){
 if(!media||!mimeTypes.has(media.media_type)||typeof media.media_b64!=='string'||media.media_b64.length>2000000||!/^[A-Za-z0-9+/]+={0,2}$/.test(media.media_b64))return null;
 return 'data:'+media.media_type+';base64,'+media.media_b64;
}
export function CampaignCreative({title,source,type,playing=false,onError,onLoad,preview=false}){
 const video=useRef(null);
 useEffect(()=>{const element=video.current;if(!element)return;if(playing)element.play().catch(()=>{});else element.pause();},[source,playing]);
 return <>{source?(type==='video/mp4'?<video ref={video} src={source} muted loop playsInline preload="metadata" aria-label={title} controls={preview} onLoadedData={onLoad} onError={onError}/>:<img src={source} alt={title} decoding="async" onLoad={onLoad} onError={onError}/>):<div className="ad-media-placeholder" role="status">جاري تحميل الإعلان…</div>}<span className="ad-caption">{title} <b aria-hidden="true">‹</b></span></>
}
function SmartAd({campaign,placement}){
 const holder=useRef(null),[media,setMedia]=useState(null),[failed,setFailed]=useState(false),[near,setNear]=useState(false),[visible,setVisible]=useState(false),[loaded,setLoaded]=useState(false),[pageVisible,setPageVisible]=useState(!document.hidden);
 const href=campaignHref(campaign);
 useEffect(()=>{
  if(!holder.current)return;
  if(!('IntersectionObserver' in window)){setNear(true);setVisible(true);return;}
  const prefetch=new IntersectionObserver(entries=>{if(entries.some(x=>x.isIntersecting)){setNear(true);prefetch.disconnect();}},{rootMargin:'160px'});
  const observer=new IntersectionObserver(entries=>setVisible(entries.some(x=>x.isIntersecting&&x.intersectionRatio>=.5)),{threshold:[0,.5]});
  prefetch.observe(holder.current);observer.observe(holder.current);
  return()=>{prefetch.disconnect();observer.disconnect()};
 },[]);
 useEffect(()=>{
  if(!near)return;const controller=new AbortController();
  window.nargisSmartAdCreative(campaign.id,{signal:controller.signal}).then(row=>{if(!controller.signal.aborted){const source=mediaSrc(row);if(source)setMedia({source,type:row.media_type});else setFailed(true)}}).catch(error=>{if(!controller.signal.aborted&&error?.name!=='AbortError'&&error?.code!=='NARGIS_ABORTED')setFailed(true)});
  return()=>controller.abort();
 },[near,campaign.id]);
 useEffect(()=>{const change=()=>setPageVisible(!document.hidden);document.addEventListener('visibilitychange',change);return()=>document.removeEventListener('visibilitychange',change)},[]);
 useEffect(()=>{if(!loaded||!visible||!pageVisible||failed)return;const timer=setTimeout(()=>record(campaign,placement,'impression'),1000);return()=>clearTimeout(timer)},[loaded,visible,pageVisible,failed,campaign.id,placement]);
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 if(failed||!href)return null;
 return <section ref={holder} className="home-ad-section smart-ad-placement" data-placement={placement} aria-label="إعلان ممول">
  <div className="resident-section-head"><small>إعلان ممول</small></div>
  <a className="home-ad-frame" href={href} aria-label={campaign.title} target={campaign.target_kind==='external'?'_blank':undefined} rel={campaign.target_kind==='external'?'noopener noreferrer':undefined} onClick={e=>{if(e.nativeEvent.isTrusted&&loaded)record(campaign,placement,'click')}}>
   <CampaignCreative title={campaign.title} source={media?.source} type={media?.type} playing={visible&&!reduced&&pageVisible} onLoad={()=>setLoaded(true)} onError={()=>setFailed(true)}/>
  </a>
 </section>
}
export function SmartPlacement({match,placement}){
 return match?.campaign?<SmartAd key={placement+':'+match.campaign.id} campaign={match.campaign} placement={placement}/>:null;
}
function CommunityAd({context}){
 const placement=context.page==='requests'?'A10':'A09';
 const {ads}=useSmartPlacements(true,[placement],context);
 return <SmartPlacement match={ads[placement]} placement={placement}/>;
}
let communityRoot=null,communityNode=null;
function clearCommunityAd(){if(communityRoot){communityRoot.unmount();communityRoot=null;communityNode=null;}}
window.nargisClearSmartCommunityAd=clearCommunityAd;
export function installSmartCommunityAds(){
 window.addEventListener('hashchange',clearCommunityAd);
 window.nargisMountSmartCommunityAd=(node,context)=>{
  if(document.body.dataset.appRole!=='resident'||!node?.isConnected||context.emergency)return;
  if(communityNode!==node){clearCommunityAd();communityNode=node;communityRoot=createRoot(node);}
  communityRoot.render(<CommunityAd context={context}/>);
 };
}
