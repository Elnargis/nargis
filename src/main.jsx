import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createPortal } from 'react-dom';
import './styles.css';
import '../style.css';
import '../reference-ui.css';
import '../video-ui02.css';
import '../video-ui03.css';
import '../video-ui05.css';
import './vibrant-v2.css';


import './visual-lock.css';
import './visual-lock-inner.css';

import {installNavigation} from './navigation-core.jsx';
import AdminMfaGate from './admin-mfa-gate.jsx';
import './smart-navigation.css';
import './commerce-v4.css';
if(document.body.dataset.appRole==='business')import('./merchant-redesign.css');
class RouteChunkBoundary extends React.Component {
  constructor(props){super(props);this.state={failed:false};}
  static getDerivedStateFromError(){return {failed:true};}
  render(){return this.state.failed?<main className="smart-page"><section className="resident-empty"><h2>تعذر تحميل الصفحة</h2><p>تحقق من الاتصال ثم حاول مرة أخرى.</p><button className="btn secondary" type="button" onClick={()=>location.reload()}>إعادة المحاولة</button></section></main>:this.props.children;}
}
function LazyRoute({children}){return <RouteChunkBoundary><React.Suspense fallback={<main className="smart-page" aria-busy="true"><section className="resident-empty" role="status">جاري التحميل…</section></main>}>{children}</React.Suspense></RouteChunkBoundary>;}
function NetworkStatus({ready}){
 const [state,setState]=useState('unknown');
 const [attempt,setAttempt]=useState(0);
 useEffect(()=>{
  if(!ready)return;
  let stopped=false,lastCheckAt=0,controller=null,timer=null;
  const check=async(force=false)=>{
   if(stopped||document.visibilityState==='hidden')return;
   if(navigator.onLine===false){controller?.abort();setState('offline');return;}
   if(!force&&Date.now()-lastCheckAt<30000)return;
   const health=window.nargisCheckServiceHealth;
   if(typeof health!=='function')return;
   lastCheckAt=Date.now();controller?.abort();
   const active=new AbortController();controller=active;let timedOut=false;
   const timeout=setTimeout(()=>{timedOut=true;active.abort();},5000);
   try{await health({signal:active.signal});if(!stopped&&controller===active)setState('online');}
   catch(error){if(!stopped&&controller===active&&(error?.name!=='AbortError'||timedOut))setState('unavailable');}
   finally{clearTimeout(timeout);}
  };
  const online=()=>{if(timer)clearTimeout(timer);timer=setTimeout(()=>check(true),250);};
  const offline=()=>{controller?.abort();lastCheckAt=0;setState('offline');};
  const visibility=()=>{if(document.visibilityState==='visible')check(false);else{controller?.abort();lastCheckAt=0;}};
  const bootReady=()=>check(true);
  window.addEventListener('online',online);
  window.addEventListener('offline',offline);
  window.addEventListener('nargis-boot-ready',bootReady);
  document.addEventListener('visibilitychange',visibility);
  check(true);
  return()=>{stopped=true;controller?.abort();if(timer)clearTimeout(timer);window.removeEventListener('online',online);window.removeEventListener('offline',offline);window.removeEventListener('nargis-boot-ready',bootReady);document.removeEventListener('visibilitychange',visibility);};
 },[ready,attempt]);
 if(state!=='offline'&&state!=='unavailable')return null;
 return <div className="network-status-banner" role="status" aria-live="polite"><span>{state==='offline'?'لا يوجد اتصال بالشبكة.':'الشبكة متصلة لكن خدمات النرجس لا تستجيب حاليًا.'}</span><button type="button" onClick={()=>setAttempt(value=>value+1)}>إعادة المحاولة</button></div>;
}

installNavigation();
const legacyScripts = ['legacy-runtime.js'];
window.nargisReactShell = true;

const applications = {
  resident: { name: 'النرجس', tagline: 'مجتمع أقرب، يوم أجمل', logo: 'assets/brand/resident-full.svg', icon: 'assets/brand/resident-install-v2-192.png', start: 'home', nav: [['#home','الرئيسية','home'],['#directory-ui','استكشف','search'],['#publish','انشر','plus'],['#favorites','المفضلة','heart'],['#account','حسابي','user']] },
  business: { name: 'النرجس بيزنس', tagline: 'نشاطك أقرب لجيرانك', logo: 'assets/brand/business-full.svg', icon: 'assets/brand/business-install-v2-192.png', start: 'mine', nav: [['#mine','لوحة النشاط','shop'],['#growth','الترويج','chart-line'],['#business/new','إضافة نشاط','plus'],['#account','حسابي','user']] },
  control: { name: 'إدارة النرجس', tagline: 'إشراف واضح وقرارات موثقة', logo: 'assets/brand/control-full.svg', icon: 'assets/brand/control-install-v2-192.png', start: 'admin-center', nav: [['#admin-center','المراجعات','check'],['#admin-accounts/0','الحسابات','user'],['#audit-log','سجل القرارات','list'],['#account','حسابي','user']] }
};
const iconPaths = {
  home: <><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M9 21v-7h6v7"/></>,
  search: <><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></>,
  plus: <path d="M12 5v14M5 12h14"/>,
  heart: <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8-7.6a5.5 5.5 0 0 0 .8-8.8z"/>,
  user: <><circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/></>,
  shop: <><path d="M3 9 6 3h12l3 6v3a3 3 0 0 1-4.5 2.6A3 3 0 0 1 12 14a3 3 0 0 1-4.5.6A3 3 0 0 1 3 12z"/><path d="M5 15v6h14v-6M10 21v-6h4v6"/></>,
  bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></>,
  check: <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11z"/><path d="m9 12 2 2 4-4"/></>,
  list: <><path d="M9 6h12M9 12h12M9 18h12"/><path d="M4 6h.01M4 12h.01M4 18h.01"/></>,
  filter: <><path d="M3 6h18M6 12h12M10 18h4"/><circle cx="7" cy="6" r="2" fill="white"/><circle cx="16" cy="12" r="2" fill="white"/></>,
  menu: <path d="M4 6h16M4 12h16M4 18h16"/>,
  cup: <><path d="M4 8h12v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M16 10h2a3 3 0 1 1 0 6h-2M7 3v2m5-2v2"/></>,
  tag: <><path d="M20 13 11 4H4v7l9 9a2 2 0 0 0 3 0l4-4a2 2 0 0 0 0-3z"/><circle cx="8.5" cy="8.5" r="1"/></>,
  wrench: <path d="M14 6a5 5 0 0 0-6 6l-5 5 4 4 5-5a5 5 0 0 0 6-6l-3 3-4-4z"/>,
  phone: <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.79 19.79 0 0 1 2.12 4.2 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.12.9.33 1.79.62 2.65a2 2 0 0 1-.45 2.11L8 9.76a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.86.29 1.75.5 2.65.62a2 2 0 0 1 1.97 2.26z"/>,

  star: <path d="m12 3 2.75 5.57 6.15.89-4.45 4.34 1.05 6.13L12 17.04 6.5 19.93l1.05-6.13L3.1 9.46l6.15-.89z"/>,
  briefcase: <><rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18M10 12v2h4v-2"/></>,
  'clipboard-list': <><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M9 9h6M9 13h6M9 17h6"/></>,
  megaphone: <><path d="M3 11v2a2 2 0 0 0 2 2h2l10 5V4L7 9H5a2 2 0 0 0-2 2zM7 15l2 6h4l-2-8M20 9a4 4 0 0 1 0 6"/></>,
  'chart-line': <><path d="M3 3v18h18M7 14l4-4 3 3 6-7M16 6h4v4"/></>,
  settings: <><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42m0-14.14-1.42 1.42m-11.3 11.3-1.42 1.42"/></>,
  'message-square': <path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5 9 9 0 0 1-4-.9L3 21l1.9-5.5a9 9 0 0 1-.9-4A8.5 8.5 0 0 1 12.5 3H13a8.5 8.5 0 0 1 8 8.5z"/>,
  'messages-square': <><path d="M21 11.5a7.5 7.5 0 0 1-7.5 7.5 8 8 0 0 1-3.5-.8L5 20l1.5-4.5a8 8 0 0 1-.8-3.5A7.5 7.5 0 0 1 13.2 4H14a7.5 7.5 0 0 1 7 7.5z"/><path d="M3 11.5A7.5 7.5 0 0 1 10.5 4"/></>,
  'shield-check': <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11z"/><path d="m9 12 2 2 4-4"/></>,
  flag: <><path d="M4 22V4m0 1c5-4 9 4 16 0v11c-7 4-11-4-16 0"/></>,
  'rotate-ccw': <><path d="M3 7v6h6M3.5 13a9 9 0 1 0 2.1-6.4L3 9"/></>,
  'user-plus': <><circle cx="9" cy="8" r="4"/><path d="M2 21v-2a7 7 0 0 1 14 0v2m4-12v6m-3-3h6"/></>,
  users: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></>,
  image: <><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></>,
  package: <><path d="m12 3 9 5v8l-9 5-9-5V8z"/><path d="m3.3 8 8.7 5 8.7-5M12 13v8M7.5 5.5l9 5"/></>

};
function Icon({name,size=23}) { return <svg aria-hidden="true" focusable="false" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{iconPaths[name]||iconPaths.list}</svg>; }
function selectedNav(role,hash) {
  const page=String(hash||'').replace(/^#/,'').split('/')[0];
  if(role==='resident'){
    if(page==='home')return '#home';
    if(['publish','new-post'].includes(page))return '#publish';
    if(page==='favorites')return '#favorites';
    if(['account','recover','reset-password','auth-return','my-reports','account-export','loyalty','loyalty-history','my-groups','activity','account-requests','my-posts','my-appeals'].includes(page))return '#account';
    return '#directory-ui';
  }
  if(role==='business'){
    if(page==='notices')return '#notices';
    if(page==='growth')return '#growth';
    if(page==='business'&&String(hash).startsWith('#business/new'))return '#business/new';
    if(['account','recover','reset-password','auth-return'].includes(page))return '#account';
    return '#mine';
  }
  if(page==='admin-accounts')return '#admin-accounts/0';
  if(page==='audit-log')return '#audit-log';
  if(['account','recover','reset-password','auth-return'].includes(page))return '#account';
  return '#admin-center';
}
const referenceArt='assets/visual-lock/';
function BrandLock({role,large=false}) {
 const app=applications[role];
 return role==='resident'?<img className={large?'lock-logo-large':'video-header-mark app-full-logo lock-logo'} src={referenceArt+'resident-logo.webp'} alt={app.name} width="182" height="88"/>:<span className={'lock-role-brand lock-'+role+(large?' large':'')}><img src={referenceArt+role+'-symbol.webp'} alt="" width="148" height="82"/><strong>{app.name}</strong></span>;
}
function ReferenceCategoryArt({name}) {return <img className="lock-category-image" src={'assets/hd/'+name+'.webp'} width="508" height="320" alt="" loading="lazy" decoding="async"/>;}
function ApprovedBusinessPhoto({businessId,index=0,className='',art='store'}) {
  const card=useRef(null);
  const [photo,setPhoto]=useState(null);
  useEffect(()=>{
    if(!businessId||typeof window.nargisApprovedBusinessPhoto!=='function')return;
    const target=card.current;if(!target)return;const controller=new AbortController();
    const load=()=>window.nargisApprovedBusinessPhoto(businessId,{signal:controller.signal}).then(src=>{if(!controller.signal.aborted&&src)setPhoto({id:businessId,src});}).catch(()=>{});
    if('IntersectionObserver'in window){const observer=new IntersectionObserver(entries=>{if(entries.some(entry=>entry.isIntersecting)){observer.disconnect();load();}},{rootMargin:'64px'});observer.observe(target);return()=>{controller.abort();observer.disconnect();};}
    load();return()=>controller.abort();
  },[businessId]);
  if(photo?.id===businessId&&photo.src)return <img ref={card} className={className} src={photo.src} alt="" width="640" height="400" loading={index<3?'eager':'lazy'} fetchPriority={index<3?'high':'low'} decoding="async" onError={()=>setPhoto(null)}/>;
  return <span ref={card} className={`${className} resident-business-photo-fallback tone-${index%6+1}`}><ReferenceCategoryArt name={art}/></span>;
}
function ContentSkeleton({kind='card'}) {
  return <div className={'ux-content-skeleton ux-skeleton-'+kind} aria-hidden="true"><span className="ux-skeleton-media"/><div className="ux-skeleton-copy"><i/><i/><i/></div><span className="ux-skeleton-action"/></div>;
}

const ResidentRoutes=React.lazy(()=>import('./resident-routes.jsx').then(m=>({default:m.createResidentRoutes({Icon,ApprovedBusinessPhoto,ContentSkeleton,ReferenceCategoryArt,catName,areaName,LazyRoute})})));
const BusinessRoutes=React.lazy(()=>import('./business-routes.jsx').then(m=>({default:m.createBusinessRoutes({applications,referenceArt,Icon,ContentSkeleton,ApprovedBusinessPhoto,LazyRoute,ReferenceCategoryArt})})));
const ControlRoutes=React.lazy(()=>import('./control-routes.jsx').then(m=>({default:m.createControlRoutes({applications,referenceArt,Icon,ContentSkeleton,LazyRoute})})));

function InstallOffer({role,ready,routeHash,installSlot}){
 const app=applications[role],key='nargis-install-offer-v2:'+role;
 const native=useRef(null),dialog=useRef(null),seen=useRef(false);
 const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[instructions,setInstructions]=useState(false);
 const standalone=()=>window.matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
 const [installed,setInstalled]=useState(standalone);
 const home=routeHash==='#'+app.start;
 const markSeen=()=>{seen.current=true;try{sessionStorage.setItem(key,'1')}catch{}};
 const dismiss=()=>{markSeen();setOpen(false);setInstructions(false);};
 useEffect(()=>{
  const before=e=>{e.preventDefault();native.current=e;};
  const done=()=>{native.current=null;markSeen();setInstalled(true);setOpen(false);};
  const mode=window.matchMedia('(display-mode: standalone)');
  const changed=()=>{if(standalone())done();else setInstalled(false);};
  window.addEventListener('beforeinstallprompt',before);window.addEventListener('appinstalled',done);mode.addEventListener?.('change',changed);
  return()=>{window.removeEventListener('beforeinstallprompt',before);window.removeEventListener('appinstalled',done);mode.removeEventListener?.('change',changed)};
 },[role]);
 useEffect(()=>{
  // Never interrupt a deep-linked task or active form with an automatic install offer.
  // Keep the approved first-entry offer and manual install affordance on each role home.
  if(!ready||installed||seen.current||!home)return;
  try{if(sessionStorage.getItem(key)==='1'){seen.current=true;return}}catch{}
  let timer;const show=()=>{if(document.body.hasAttribute('data-booting'))return;observer.disconnect();timer=setTimeout(()=>{if((location.hash||'#'+app.start)==='#'+app.start&&!standalone()&&!seen.current&&!document.querySelector('dialog[open]')){markSeen();setOpen(true)}},450)};
  const observer=new MutationObserver(show);observer.observe(document.body,{attributes:true,attributeFilter:['data-booting']});show();
  return()=>{observer.disconnect();clearTimeout(timer)};
 },[ready,installed,role,routeHash,home]);
 useEffect(()=>{
  const d=dialog.current;if(!d)return;
  if(open&&!d.open)d.showModal();else if(!open&&d.open)d.close();
 },[open,installed]);

 const install=async()=>{
  if(busy)return;const event=native.current;
  if(!event){setInstructions(true);return}
  setBusy(true);native.current=null;
  try{await event.prompt();const choice=await event.userChoice;if(choice?.outcome==='accepted'){markSeen();setOpen(false);}else dismiss()}
  catch{setInstructions(true)}finally{setBusy(false)}
 };
 const ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 const inApp=/FBAN|FBAV|Instagram|Messenger|WhatsApp|; wv\)/i.test(navigator.userAgent);
 if(installed||!ready)return null;
 return <>
  {home&&!open&&(role==='resident'?(installSlot?createPortal(<div className="install-entry"><button id="install-app" type="button" onClick={()=>{setInstructions(false);markSeen();setOpen(true)}}><span className="install-entry-icon" aria-hidden="true"><svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="6" y="2" width="12" height="20" rx="3"/><path d="M12 6v8m-3-3 3 3 3-3m-4 5h2"/></svg></span><span className="install-entry-copy"><strong>ثبّت التطبيق</strong><small>النرجس أقرب إليك</small></span><span className="install-entry-arrow" aria-hidden="true">‹</span></button></div>,installSlot):null):<div className="install-entry"><button id="install-app" type="button" onClick={()=>{setInstructions(false);markSeen();setOpen(true)}}><span className="install-entry-icon" aria-hidden="true"><svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="6" y="2" width="12" height="20" rx="3"/><path d="M12 6v8m-3-3 3 3 3-3m-4 5h2"/></svg></span><span className="install-entry-copy"><strong>ثبّت التطبيق</strong><small>النرجس أقرب إليك</small></span><span className="install-entry-arrow" aria-hidden="true">‹</span></button></div>)}
  <dialog ref={dialog} className={'install-offer install-offer-'+role} aria-labelledby="install-offer-title" aria-describedby="install-offer-desc" onCancel={e=>{e.preventDefault();if(!busy)dismiss()}} onClick={e=>{if(e.target===e.currentTarget&&!busy)dismiss()}}>
   <div className="install-offer-body">
    <button className="install-offer-close" type="button" aria-label="إغلاق" disabled={busy} onClick={dismiss}>×</button>
    <div className="install-offer-art"><span className="install-offer-device"><img src={app.icon} width="80" height="80" alt=""/></span><span className="install-offer-bolt" aria-hidden="true">↯</span></div>
    <span className="install-offer-kicker">{app.name} • على موبايلك</span>
    <h2 id="install-offer-title">أهلًا بك في {app.name}</h2>
    <p id="install-offer-desc">محلات وخدمات منطقتك، بضغطة واحدة</p>
    <div className="install-offer-benefits">{[['shop','كل ما تحتاجه بالقرب منك','محلات وخدمات في منطقتك'],['tag','اكتشف أفضل العروض','عروض منشورة من أصحاب الأنشطة'],['check','وصول سهل وسريع','افتح التطبيق مباشرة من الشاشة الرئيسية']].map(([icon,title,desc])=><div key={icon}><span><Icon name={icon} size={25}/></span><div><b>{title}</b><small>{desc}</small></div></div>)}</div>
    {instructions?<div className="install-offer-guide" role="status"><strong>طريقة التثبيت</strong><p>{inApp?'افتح الرابط في Chrome أو Safari من قائمة المتصفح، وبعدها اختار تثبيت التطبيق أو إضافة إلى الشاشة الرئيسية.':ios?'من Safari اضغط مشاركة، ثم «إضافة إلى الشاشة الرئيسية»، واضغط إضافة.':'من قائمة المتصفح (⋮) اختار «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية» لو الخيار متاح.'}</p></div>:null}
    <button className="install-offer-primary" type="button" disabled={busy} onClick={instructions?dismiss:install}>{busy?'جاري فتح التثبيت…':instructions?'تمام، فهمت':'ثبّت التطبيق'}</button>
    <button className="install-offer-later" type="button" disabled={busy} onClick={dismiss}>مش دلوقتي</button>
   </div>
  </dialog>
 </>;
}
// Contextual opt-in; never trigger native permission without an explicit click.
function PushOffer({role,ready,routeHash}){
 const dialog=useRef(null),generation=useRef(0),inFlight=useRef(false);
 const [candidate,setCandidate]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[authRevision,setAuthRevision]=useState(0);
 const key='nargis-push-onboarding-v2:'+role;
 const deferred=()=>{let saved='';try{saved=localStorage.getItem(key)||''}catch{}return saved==='enabled'||Number(saved)>Date.now()};
 const remember=value=>{try{localStorage.setItem(key,value)}catch{}};
 const close=(defer=false)=>{if(defer)remember(String(Date.now()+7*86400000));setCandidate(false);setError('')};
 useEffect(()=>{const changed=()=>{generation.current++;setCandidate(false);setError('');setAuthRevision(x=>x+1)};window.addEventListener('nargis-auth-changed',changed);return()=>window.removeEventListener('nargis-auth-changed',changed)},[]);
 useEffect(()=>{
  if(!ready||!['resident','business'].includes(role)){setCandidate(false);return}
  let alive=true,timer;
  const run=async()=>{
   if(!alive)return;
   if(document.body.hasAttribute('data-booting')||document.querySelector('dialog[open]')||inFlight.current||document.visibilityState==='hidden'){timer=setTimeout(run,500);return}
   try{
    const state=await window.nargisPushOfferState?.();
    if(!alive)return;
    if(state?.offer&&!deferred()){
     if(document.querySelector('dialog[open]')){timer=setTimeout(run,500);return}
     setError('');setCandidate(true);
    }
   }catch{/* Keep the app usable if push setup is unavailable. */}
  };
  const resume=()=>{if(document.visibilityState==='visible')run()};
  document.addEventListener('visibilitychange',resume);
  timer=setTimeout(run,250);
  return()=>{alive=false;clearTimeout(timer);document.removeEventListener('visibilitychange',resume)};
 },[role,ready,authRevision]);
 useEffect(()=>{const d=dialog.current;if(!d)return;if(candidate&&!d.open){if(!document.querySelector('dialog[open]'))d.showModal();else setCandidate(false)}else if(!candidate&&d.open)d.close()},[candidate]);
 const enable=async()=>{
  if(!candidate||busy||inFlight.current)return;
  const epoch=generation.current;inFlight.current=true;setBusy(true);setError('');
  try{
   if(await window.nargisEnablePush()!==true)throw Error('تعذر تفعيل الإشعارات. حاول مرة أخرى.');
   if(epoch!==generation.current)return;
   remember('enabled');close();
   window.nargisSuccessV51?.('تم تفعيل الإشعارات على الجهاز، وسيتم ربطها بحسابك بعد تسجيل الدخول أو اعتماد النشاط.');
   window.dispatchEvent(new Event('nargis-notices-changed'));
  }catch(e){
   if(epoch!==generation.current)return;
   if(typeof Notification!=='undefined'&&Notification.permission==='denied'){remember(String(Date.now()+7*86400000));setError('الإشعارات محظورة. يمكنك السماح بها لاحقًا من إعدادات المتصفح أو الهاتف.')}
   else setError(e?.message||'تعذر تفعيل الإشعارات. حاول مرة أخرى.');
  }finally{inFlight.current=false;setBusy(false)}
 };
 if(!['resident','business'].includes(role)||!ready)return null;
 return <dialog ref={dialog} className={'install-offer install-offer-'+role+' push-offer'} aria-labelledby="push-offer-title" aria-describedby="push-offer-desc" onCancel={e=>{e.preventDefault();if(!busy)close(true)}} onClick={e=>{if(e.target===e.currentTarget&&!busy)close(true)}}>
  <div className="install-offer-body">
   <button type="button" className="install-offer-close" aria-label="إغلاق" disabled={busy} onClick={()=>close(true)}>×</button>
   <div className="install-offer-art"><span className="install-offer-device"><Icon name="bell" size={54}/></span></div>
   <h2 id="push-offer-title">خليك على اطلاع بكل جديد 🔔</h2>
   <p id="push-offer-desc">{role==='business'?'اعرف أول بأول طلبات العملاء وتحديثات نشاطك ورسائل الإدارة، حتى والتطبيق مقفول.':'تابع الردود على طلباتك والعروض المهمة ورسائل النرجس، حتى والتطبيق مقفول.'}</p>
   <p className="muted">تقدر توقف الإشعارات أو تغيّر تفضيلاتك في أي وقت.</p>
   {error&&<p role="status" className="install-offer-guide">{error}</p>}
   <button type="button" className="install-offer-primary" id="push-offer-enable" disabled={busy||(typeof Notification!=='undefined'&&Notification.permission==='denied')} onClick={enable}>{busy?'جاري التفعيل…':'فعّل الإشعارات'}</button>
   <button type="button" className="install-offer-later" disabled={busy} onClick={()=>close(true)}>مش دلوقتي</button>
  </div>
 </dialog>;
}
// Persistent feedback, outside route components, survives navigation.
function ActionFeedback(){
 const [feedback,setFeedback]=useState(null);
 const seq=useRef(0);
 useEffect(()=>{const receive=event=>{const message=event.detail;if(typeof message==='string'&&message.trim())setFeedback({message:message.trim().slice(0,180),id:++seq.current})};window.addEventListener('nargis-action-success',receive);return()=>window.removeEventListener('nargis-action-success',receive)},[]);
 useEffect(()=>{if(!feedback)return;const timer=setTimeout(()=>setFeedback(null),3200);return()=>clearTimeout(timer)},[feedback]);
 return <div className="v51-feedback-region" role="status" aria-live="polite" aria-atomic="true">{feedback&&<div key={feedback.id} className="v51-feedback"><span aria-hidden="true"><Icon name="check" size={24}/></span><strong>{feedback.message}</strong><button type="button" aria-label="إغلاق الرسالة" onClick={()=>setFeedback(null)}>×</button></div>}</div>;
}
window.nargisSuccessV51=message=>window.dispatchEvent(new CustomEvent('nargis-action-success',{detail:message}));
function NotificationBell({ready,routeHash,onRouteChange}){
 const [unread,setUnread]=useState(false);
 const isNotice=hash=>/^#notices(?:\/|$)/.test(hash);
 const open=isNotice(routeHash);
 const previous=useRef(null);
 const fallback='#'+(applications[document.body.dataset.appRole]?.start||'home');
 const toggle=event=>{event.preventDefault();const hash=location.hash||fallback;if(isNotice(hash)){const target=previous.current&&!isNotice(previous.current)?previous.current:fallback;location.replace(target);onRouteChange(location.hash||target);}else{previous.current=hash;location.hash='#notices';onRouteChange(location.hash||'#notices');}};
 useEffect(()=>{if(!ready)return;let live=true,busy=false,queued=false,generation=0,timer=null;const refresh=async()=>{if(!live||open||document.visibilityState==='hidden')return;if(busy){queued=true;return}busy=true;const token=generation;try{const value=await window.nargisUnreadV51();if(live&&token===generation)setUnread(Boolean(value));}catch{}finally{if(token===generation){busy=false;if(queued){queued=false;refresh()}}}};const authChanged=()=>{generation++;busy=false;queued=false;setUnread(false);if(!open)refresh()};if(!open){refresh();timer=setInterval(refresh,60000);document.addEventListener('visibilitychange',refresh);window.addEventListener('nargis-notices-changed',refresh);}window.addEventListener('nargis-auth-changed',authChanged);return()=>{live=false;if(timer)clearInterval(timer);document.removeEventListener('visibilitychange',refresh);window.removeEventListener('nargis-notices-changed',refresh);window.removeEventListener('nargis-auth-changed',authChanged)}},[ready,open]);
 return <a className="header-action icon-only v51-bell" href="#notices" onClick={toggle} aria-expanded={open} aria-label={open?'إغلاق الإشعارات':unread?'الإشعارات، لديك تحديث جديد':'الإشعارات'}><Icon name="bell" size={21}/>{unread&&<span className="v51-unread-dot" aria-hidden="true"/>}</a>;
}
function AppShell({entryRole}={}) {
  const role = Object.hasOwn(applications,entryRole) ? entryRole : (Object.hasOwn(applications,document.body.dataset.appRole) ? document.body.dataset.appRole : 'resident');
  const navRef = useRef(null);
  const [routeHash,setRouteHash]=useState(()=>location.hash||'#'+(applications[role]?.start||'home'));
  const [merchantAuth,setMerchantAuth]=useState(()=>role==='business'?'checking':'authenticated');
  const [legacyReady,setLegacyReady]=useState(false);
  const [residentStylesReady,setResidentStylesReady]=useState(()=>role!=='resident');
  const [residentDiscoveryStylesReady,setResidentDiscoveryStylesReady]=useState(false);
  const [installSlot,setInstallSlot]=useState(null);
  const app = applications[role];
  useEffect(()=>{if(role!=='resident')return;let cancelled=false;Promise.all([import('./resident-home.css'),import('./startup-community.css')]).then(()=>{if(!cancelled){performance.mark('nargis-resident-styles-ready');performance.measure('nargis-resident-react-shell-to-styles','nargis-react-shell-mounted','nargis-resident-styles-ready');setResidentStylesReady(true);}}).catch(()=>{if(!cancelled)setResidentStylesReady(true);});return()=>{cancelled=true;};},[role]);
  useEffect(()=>{if(role!=='resident'||routeHash!=='#directory-ui')return;let cancelled=false;Promise.all([import('./resident-discovery-v2.css'),import('./resident-directory-workspace.jsx')]).then(()=>{if(!cancelled)setResidentDiscoveryStylesReady(true);}).catch(()=>{if(!cancelled)setResidentDiscoveryStylesReady(true);});return()=>{cancelled=true;};},[role,routeHash]);
  useEffect(()=>{window.dispatchEvent(new Event('nargis-react-shell-ready'));performance.mark('nargis-react-shell-mounted');},[]);
  useEffect(()=>{const changed=()=>setRouteHash(location.hash||'#'+app.start);window.addEventListener('hashchange',changed);return()=>window.removeEventListener('hashchange',changed);},[app.start]);
  useEffect(()=>{
    if(role!=='business'||!legacyReady)return;
    let alive=true,revision=0;
    const verify=async()=>{
      const current=++revision;
      setMerchantAuth('checking');
      try{
        const authenticated=await window.nargisMerchantSessionCheck?.();
        if(alive&&current===revision)setMerchantAuth(authenticated?'authenticated':'guest');
      }catch{if(alive&&current===revision)setMerchantAuth('guest');}
    };
    void verify();
    const changed=()=>{void verify();};
    window.addEventListener('nargis-auth-changed',changed);
    return()=>{alive=false;revision++;window.removeEventListener('nargis-auth-changed',changed);};
  },[role,legacyReady]);
  const merchantAuthRoute=new RegExp('^#(?:account|recover|reset-password|auth-return)(?:/|$)').test(routeHash||'#account');
  const merchantGuest=role==='business'&&merchantAuth!=='authenticated';
  useEffect(()=>{
    if(role!=='business')return;
    document.body.dataset.merchantAuth=merchantAuth;
    document.body.dataset.merchantAuthView=merchantAuthRoute?'auth':'app';
    const legacyMain=document.getElementById('main');
    if(legacyMain)legacyMain.style.visibility=merchantAuth==='checking'||(merchantAuth==='guest'&&!merchantAuthRoute)?'hidden':'';
    if(merchantAuth==='guest'&&!merchantAuthRoute){location.replace('#account');setRouteHash('#account');}
  },[role,merchantAuth,merchantAuthRoute]);
  useEffect(() => {
    const updateCurrent = () => {
      const active=selectedNav(role,location.hash||'#'+app.start);
      document.querySelectorAll('#nav a,.merchant-sidebar-nav a').forEach(link=>{
        if(link.getAttribute('href')===active)link.setAttribute('aria-current','page');
        else link.removeAttribute('aria-current');
      });
    };
    updateCurrent();
    window.addEventListener('hashchange',updateCurrent);
    return()=>window.removeEventListener('hashchange',updateCurrent);
  }, [role,app.start]);
  useEffect(() => {
    let stopped = false;
    const load = async () => {
      const rolePreload=document.querySelector('link[data-legacy-role]');
      const extra=rolePreload?.getAttribute('href');
      if(rolePreload&&(!extra||rolePreload.dataset.legacyRole!==role||!['resident','business','control'].includes(role)))throw Error('Invalid role runtime preload');
      // Classic role declarations precede shared routing; they have no top-level side effects.
      for (const src of [...(extra?[extra]:[]),...legacyScripts]) {
        await new Promise((resolve, reject) => {
          const script = document.createElement('script');
          const preload = document.querySelector('link[rel="preload"][as="script"][href*="legacy-runtime.js"]');
          const runtimeHref=src===legacyScripts[0]?(preload?.getAttribute('href')||src):src;
          const runtimeURL=new URL(runtimeHref,document.baseURI);
          if(runtimeURL.origin!==location.origin||!(src===legacyScripts[0]?runtimeURL.pathname.endsWith('/legacy-runtime.js'):runtimeURL.pathname.endsWith('/legacy-'+role+'.js')&&/^\?v=[0-9a-f]{16}$/.test(runtimeURL.search))){reject(new Error('Invalid runtime URL'));return;}
          script.src = runtimeURL.href;
          script.async = false;
          script.onload = resolve;
          script.onerror = () => reject(new Error('تعذر تحميل التطبيق. تحقق من الاتصال ثم أعد المحاولة.'));
          document.body.append(script);
        });
        if (stopped) return;
      }
      const root=document.getElementById('main');
      if(root)root.setAttribute('aria-busy','false');
      // Auth callbacks and the legacy role router may replace the hash during boot.
      setRouteHash(location.hash||'#'+app.start);
      setLegacyReady(true);
      requestAnimationFrame(()=>requestAnimationFrame(()=>{if(stopped)return;window.dispatchEvent(new Event('nargis-boot-ready'));}));
    };
    load().catch(error => {
      if(stopped)return;
      document.getElementById('main')?.setAttribute('aria-busy','false');
      window.nargisRecordStartupDiagnostic?.('boot-load-failed',{message:String(error?.message||error).slice(0,240)});
      window.dispatchEvent(new Event('nargis-boot-failed'));
    });
    return () => { stopped = true; };
  }, []);
  return <>
    {(!merchantGuest||role!=='business')&&<ActionFeedback/>}
    {(!merchantGuest||role!=='business')&&<button type="button" id="skip16" className="skip16">انتقل إلى المحتوى</button>}
    <div className={`shell ${role==='business'?'merchant-shell':''}`}>
      {role==='business'&&!merchantGuest&&<aside className="merchant-sidebar" aria-label="تنقل التاجر"><a className="merchant-sidebar-brand" href="#mine"><BrandLock role="business"/><span><b>النرجس بيزنس</b><small>مساحة إدارة النشاط</small></span></a><nav className="merchant-sidebar-nav" aria-label="الأقسام الرئيسية">{app.nav.map(([href,label,ico])=><a key={href} href={href}><Icon name={ico} size={19}/><span>{label}</span></a>)}</nav><div className="merchant-sidebar-foot"><span className="merchant-sidebar-mark">N</span><span><b>النرجس</b><small>إدارة أعمالك المحلية</small></span></div></aside>}
      <header id="ref-header"><div className={`ref-header-inner app-header-${role}`}>
        {role==='business'&&merchantGuest?<div className="brand" aria-label={app.name}><BrandLock role={role}/></div>:<a className="brand" href={'#'+app.start} aria-label={app.name+' الرئيسية'}><BrandLock role={role}/></a>}
        {<div className="ref-region-wrap" hidden={role!=='resident'} aria-hidden={role!=='resident'?true:undefined}><label className="region"><span className="region-symbol" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></svg></span><span className="region-copy"><small>منطقتك</small><select id="region" aria-label="اختر المنطقة" defaultValue="all"><option value="all">النرجس 1 و 2</option><option value="n1">النرجس 1</option><option value="n2">النرجس 2</option></select></span><span className="region-arrow" aria-hidden="true">⌄</span></label></div>}
        <div id="ref-head-actions">{role==='resident'&&<button className="video-circle" id="video-menu" type="button" aria-label="فتح القائمة"><Icon name="menu" size={20}/></button>}{role==='business'&&!merchantGuest&&<a className="merchant-header-add" href="#business/new"><Icon name="plus" size={18}/><span>إضافة نشاط</span></a>}{role==='business'&&merchantGuest&&<a className="merchant-header-auth" href="#account">تسجيل الدخول / إنشاء حساب</a>}{(!merchantGuest||role!=='business')&&<NotificationBell ready={legacyReady} routeHash={routeHash} onRouteChange={setRouteHash}/>}</div>
      </div></header>
       <NetworkStatus ready={legacyReady}/>
      {(!merchantGuest||role!=='business')&&<InstallOffer role={role} ready={legacyReady} routeHash={routeHash} installSlot={installSlot}/>}
      {(!merchantGuest||role!=='business')&&<PushOffer role={role} ready={legacyReady} routeHash={routeHash}/>}
      {role==='resident'&&!residentStylesReady&&<main className="smart-page" aria-busy="true"><section className="resident-empty" role="status">جاري تجهيز الصفحة…</section></main>}
      {role==='resident'&&residentStylesReady&&<LazyRoute key="resident-routes"><ResidentRoutes routeHash={routeHash} legacyReady={legacyReady} residentDiscoveryStylesReady={residentDiscoveryStylesReady} setInstallSlot={setInstallSlot}/></LazyRoute>}
      {role==='business'&&!merchantGuest&&<main className={`merchant-main ${(['#mine','#growth','#business/new'].includes(routeHash)||routeHash.startsWith('#rating-feedback/')||routeHash.startsWith('#edit/')||routeHash.startsWith('#manage/')||routeHash.startsWith('#item/'))?'merchant-main-react':''}`}><LazyRoute key="business-routes"><BusinessRoutes routeHash={routeHash} legacyReady={legacyReady}/></LazyRoute></main>}
      {role==='control'&&<AdminMfaGate active={role==='control'} ready={legacyReady} routeHash={routeHash}><LazyRoute key="control-routes"><ControlRoutes routeHash={routeHash} legacyReady={legacyReady}/></LazyRoute></AdminMfaGate>}
      {!merchantGuest&&<nav aria-label="القائمة الرئيسية" id="nav" ref={navRef}>{app.nav.map(([href,label,ico])=><a key={href} href={href}><Icon name={ico}/><span>{label}</span></a>)}</nav>}
    </div>

  </>;
}

window.nargisReactOwnsRoute=()=>{const role=document.body.dataset.appRole,hash=location.hash;return role==='resident'&&(!hash||hash==='#home'||hash==='#directory-ui'||hash==='#offers-ui'||hash==='#maintenance-ui'||hash==='#category/offers'||hash.startsWith('#store/')||hash.startsWith('#listing/'))||role==='business'&&(!hash||hash==='#mine'||hash==='#growth'||hash==='#business/new'||hash.startsWith('#edit/')||hash.startsWith('#manage/')||hash.startsWith('#item/')||hash.startsWith('#rating-feedback/'))||role==='control'&&(!hash||(hash==='#admin-center'||hash==='#admin-sections'||hash==='#ads-admin'||hash==='#ratings-admin'||hash==='#growth-admin'||hash==='#broadcast-admin'));};

export function mountNargisApp(role) {
  if(!Object.hasOwn(applications,role))throw new Error('Unknown Nargis application entry: '+role);
  if(document.body.dataset.appRole!==role)throw new Error('Nargis entry does not match the HTML role');
  createRoot(document.getElementById('root')).render(<AppShell entryRole={role}/>);
}
