import {ListingPhoto} from './listing-photo-v5.jsx';
import {SmartPlacement,useSmartPlacements} from './smart-ads-ui.jsx';
import React,{useEffect,useRef,useState} from 'react';
export const mimeTypes=['image/jpeg','image/png','image/webp','image/gif','video/mp4'];
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function adHref(ad){const v=String(ad.target_value||'');if(ad.target_kind==='external'){try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password?u.href:null}catch{return null}}if(!uuid.test(v))return null;const prefix=({business:'#store/',product:'#listing/product/',offer:'#listing/offer/',post:'#post/'})[ad.target_kind];return typeof prefix==='string'?prefix+v:null;}
const safeMedia=row=>row&&mimeTypes.includes(row.media_type)&&/^[A-Za-z0-9+/]+={0,2}$/.test(row.media_b64||'')?'data:'+row.media_type+';base64,'+row.media_b64:null;
import {origins,rememberRouteOrigin} from './navigation-core.jsx';
// Bound retained route state for long browsing sessions.


export function BackLink({fallback='#home'}){return <a className="form-back" href={origins.get(location.hash)||fallback}>‹ رجوع</a>}
function useReducedMotion(){const [reduced,setReduced]=useState(()=>matchMedia('(prefers-reduced-motion: reduce)').matches);useEffect(()=>{const media=matchMedia('(prefers-reduced-motion: reduce)');const change=()=>setReduced(media.matches);media.addEventListener('change',change);return()=>media.removeEventListener('change',change)},[]);return reduced;}
function AdMedia({row,admin=false,playing=false}){const video=useRef(null);const [src,setSrc]=useState(null),[failed,setFailed]=useState(false);useEffect(()=>{const controller=new AbortController();setSrc(null);setFailed(false);Promise.resolve().then(()=>window.nargisAdMedia(row.slot,admin,{signal:controller.signal})).then(m=>{if(!controller.signal.aborted){const media=safeMedia(m);setSrc(media);setFailed(!media)}}).catch(()=>{if(!controller.signal.aborted)setFailed(true)});return()=>controller.abort()},[row.slot,row.media_type,admin]);useEffect(()=>{const element=video.current;if(!element)return;if(playing&&!admin)element.play().catch(()=>{});else element.pause()},[src,playing,admin]);if(!src)return <div className="ad-media-placeholder" role="status">{failed?'وسائط الإعلان غير متاحة':'جاري تحميل الإعلان…'}</div>;return row.media_type==='video/mp4'?<video ref={video} src={src} muted loop controls={admin} playsInline preload="metadata" aria-label={row.title}/>:<img src={src} alt={row.title} decoding="async"/>}
export function AdCreative({row,sourceRow=row,src=null,mediaType,preview=false,playing=false,revision=0}) {
 const type=mediaType||sourceRow.media_type;
 return <>{src?(type==='video/mp4'?<video src={src} muted playsInline controls preload="metadata" aria-label={row.title||'معاينة الفيديو'}/>:<img src={src} alt={row.title||'معاينة الإعلان'}/>):sourceRow.title?<AdMedia key={sourceRow.slot+'|'+revision} row={sourceRow} admin={preview} playing={playing}/>:<div className="ad-media-placeholder ad-empty-art">ارفع صورة أو فيديو لمعاينة الإعلان هنا</div>}<span className="ad-caption">{row.title||'عنوان الإعلان'} <b>‹</b></span></>
}
export function HomeAds({ready}){
 const [ads,setAds]=useState([]),[index,setIndex]=useState(0),[paused,setPaused]=useState(false),[mediaRevision,setMediaRevision]=useState(0);
 const start=useRef(null),reduced=useReducedMotion(),[visible,setVisible]=useState(()=>!document.hidden);
 useEffect(()=>{const change=()=>setVisible(!document.hidden);document.addEventListener('visibilitychange',change);return()=>document.removeEventListener('visibilitychange',change)},[]);
 useEffect(()=>{
  if(!ready)return;
  let live=true,controller=null;
  const load=()=>{
   controller?.abort();const current=new AbortController();controller=current;
   window.nargisAdsRead(false,{signal:current.signal}).then(result=>{
    if(!live||current.signal.aborted)return;
    const rows=(result.rows||[]).filter(adHref).slice(0,3);
    setAds(rows);setIndex(value=>rows.length?Math.min(value,rows.length-1):0);
   }).catch(()=>{});
  };
  const invalidate=event=>{
   const endpoint=String(event?.detail?.endpoint||'').split('?')[0];
   if(!endpoint||endpoint==='/rest/v1/home_ad_slots'){setMediaRevision(value=>value+1);load();}
  };
  load();window.addEventListener('nargis-data-cache-invalidated',invalidate);
  return()=>{live=false;controller?.abort();window.removeEventListener('nargis-data-cache-invalidated',invalidate)};
 },[ready]);
 useEffect(()=>{if(ads.length<2||paused||reduced||!visible)return;const timer=setInterval(()=>{if(!document.hidden)setIndex(i=>(i+1)%ads.length)},5000);return()=>clearInterval(timer)},[ads.length,paused,reduced,visible]);
 if(!ads.length)return null;
 const row=ads[index%ads.length],href=adHref(row);
 return <section className="home-ad-section" aria-label="إعلانات النرجس"><div className="resident-section-head"><h2>إعلانات الحي</h2><small>إعلان</small></div><a className="home-ad-frame" href={href} target={row.target_kind==='external'?'_blank':undefined} rel={row.target_kind==='external'?'noopener noreferrer':undefined} onTouchStart={e=>{start.current=e.touches[0].clientX}} onTouchEnd={e=>{if(start.current!=null){const dx=e.changedTouches[0].clientX-start.current;if(Math.abs(dx)>40){e.preventDefault();setIndex(i=>(i+(dx>0?1:ads.length-1))%ads.length)}start.current=null}}} aria-label={row.title}><AdCreative row={row} playing={!paused&&!reduced&&visible} revision={mediaRevision}/></a>{(ads.length>1||row.media_type==='video/mp4')&&<div className="ad-controls">{ads.map((ad,i)=><button type="button" key={ad.slot} aria-label={'الإعلان '+(i+1)} aria-pressed={i===index%ads.length} onClick={()=>setIndex(i)}/>)}{!reduced&&<button type="button" className="ad-pause" aria-pressed={paused} onClick={()=>setPaused(x=>!x)}>{paused?'تشغيل':'إيقاف'}</button>}</div>}</section>
}
export function ListingDetail({ready,hash}){
 const [,kind,id]=hash.slice(1).split('/');
 const [row,setRow]=useState(undefined),[error,setError]=useState(false),[retry,setRetry]=useState(0);
 useEffect(()=>{
  if(!ready)return;
  const controller=new AbortController();
  setRow(undefined);setError(false);
  Promise.resolve().then(()=>window.nargisListingData(kind,id,{signal:controller.signal}))
   .then(r=>{if(!controller.signal.aborted)setRow(r)})
   .catch(error=>{if(!controller.signal.aborted&&error?.name!=='AbortError'&&error?.code!=='NARGIS_ABORTED')setError(true)});
  return()=>controller.abort();
 },[ready,kind,id,retry]);
 const detailAds=useSmartPlacements(ready&&!!row,['A08'],{page:'detail',query:row?.title||row?.name||'',businessId:row?.business_id});
 const fallback=kind==='offer'?'#offers-ui':'#directory-ui';
 const money=value=>new Intl.NumberFormat('ar-EG',{maximumFractionDigits:2}).format(Number(value))+' ج.م';
 return <main className="smart-page listing-detail"><BackLink fallback={fallback}/>
 {error?<div className="resident-empty" role="status"><h2>تعذر تحميل التفاصيل</h2><p>تحقق من الاتصال وحاول مرة أخرى.</p><button className="btn secondary" type="button" onClick={()=>setRetry(x=>x+1)}>إعادة المحاولة</button></div>:row===undefined?<div className="panel ux-listing-skeleton" role="status" aria-label="جاري تحميل التفاصيل"><i/><i/><i/><i/></div>:!row?<div className="resident-empty"><h2>العنصر غير متاح</h2><p>قد يكون العرض انتهى أو تم إيقاف النشر.</p><a href={fallback} className="btn">استكشف البدائل</a></div>:<article className="panel listing-panel">
 <div className="ux-listing-cover"><ListingPhoto kind={kind} id={id} alt={row.title||row.name} fallback={<img src={'assets/hd/'+(kind==='offer'?'offer':row.kind==='service'?'tools':row.kind==='menu'?'bowl':'store')+'.webp'} alt="" width="508" height="320" decoding="async"/>}/></div>
 <div className="ux-listing-info"><span className="ux-listing-kind">{kind==='offer'?'عرض':row.kind==='service'?'خدمة':row.kind==='menu'?'منيو':'منتج'}</span><h1>{row.title||row.name}</h1>{row.business_id&&<p className="ux-listing-source">من نشاط <a href={'#store/'+row.business_id} onClick={()=>rememberRouteOrigin('#store/'+row.business_id,location.hash)} aria-label={'زيارة نشاط '+(row.businesses?.name||'صاحب العرض')}>{row.businesses?.name||'عرض بيانات النشاط'}</a></p>}<p>{row.description}</p><div className="ux-listing-price" aria-label={row.price==null?'السعر عند التواصل':'السعر '+money(row.price)}>{row.old_price!=null&&<span className="ux-listing-old-price"><small>بدلًا من</small><del>{money(row.old_price)}</del></span>}<span className="ux-listing-current-price"><small>{kind==='offer'?'سعر العرض':'السعر'}</small><strong>{row.price==null?'السعر عند التواصل':money(row.price)}</strong></span></div>{kind==='offer'&&row.ends_at&&Number.isFinite(Date.parse(row.ends_at))&&<p className="ux-listing-expiry">ينتهي العرض في {new Date(row.ends_at).toLocaleDateString('ar-EG')}</p>}</div>
 <div className="ux-listing-actions"><a className="btn" href={'#store/'+row.business_id} aria-label={'عرض بيانات النشاط والتواصل مع '+(row.businesses?.name||'النشاط')}>بيانات النشاط والتواصل</a><a className="btn secondary" href={'#report/'+(kind==='offer'?'offer_id':'catalog_id')+'/'+row.id} aria-label={'الإبلاغ عن '+(kind==='offer'?'العرض ':'المنتج ')+(row.title||row.name||'')}>إبلاغ</a></div></article>}{row&&<SmartPlacement placement="A08" match={detailAds.ads.A08}/>}</main>
}
