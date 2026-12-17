import React, { useEffect, useRef, useState } from 'react';
import {BackLink} from './smart-navigation.jsx';
import {SmartPlacement,useSmartPlacements} from './smart-ads-ui.jsx';
import {useRatingSummaries,RatingStars,RatingPanel} from './ratings.jsx';
import {ListingPhoto} from './listing-photo-v5.jsx';
import {useResidentFavoriteState} from './resident-catalog-shared.jsx';

const residentStoreCatalogFilters=new Map();
function rememberResidentStoreCatalogFilter(id,kind){
 residentStoreCatalogFilters.delete(id);
 if(kind!=='all')residentStoreCatalogFilters.set(id,kind);
 while(residentStoreCatalogFilters.size>60)residentStoreCatalogFilters.delete(residentStoreCatalogFilters.keys().next().value);
}
const publicSocialLabels={facebook:'Facebook',instagram:'Instagram',tiktok:'TikTok',youtube:'YouTube',website:'الموقع الإلكتروني'};
const publicSocialHosts={facebook:['facebook.com','fb.com'],instagram:['instagram.com'],tiktok:['tiktok.com'],youtube:['youtube.com','youtu.be']};
function visibleBusinessSocialLinks(value){
 const source=value&&typeof value==='object'&&!Array.isArray(value)?value:{};
 return Object.keys(publicSocialLabels).flatMap(key=>{
  const raw=source[key];if(typeof raw!=='string'||raw.length>300)return [];
  try{const url=new URL(raw);if(url.protocol!=='https:'||url.username||url.password)return [];
   if(key!=='website'&&!publicSocialHosts[key].some(host=>url.hostname===host||url.hostname.endsWith('.'+host)))return [];
   return [{key,label:publicSocialLabels[key],href:url.href}];
  }catch{return [];}
 });
}
export function createResidentStore(shared) {
  const {Icon,ReferenceCategoryArt,catName,areaName}=shared;
  function StoreLoyalty({id,ready}) {
   const [data,setData]=useState({state:'loading'}),[busy,setBusy]=useState(false),[note,setNote]=useState(''),[revision,setRevision]=useState(0);
   const mounted=useRef(false);
   useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[]);
   useEffect(()=>{const update=()=>{setData({state:'loading'});setNote('');setRevision(n=>n+1)};window.addEventListener('nargis-auth-changed',update);return()=>window.removeEventListener('nargis-auth-changed',update)},[]);
   useEffect(()=>{if(!ready)return;const controller=new AbortController();setData({state:'loading'});window.nargisStoreLoyalty(id,{signal:controller.signal}).then(x=>{if(!controller.signal.aborted)setData(x)}).catch(error=>{if(!controller.signal.aborted&&error?.name!=='AbortError'&&error?.code!=='NARGIS_ABORTED')setData({state:'error'})});return()=>controller.abort()},[ready,id,revision]);
   if(data.state==='unavailable')return null;
   if(data.state==='loading')return <section className="panel" data-store-loyalty="true" aria-busy="true"><h2>كارت الولاء</h2><p role="status">{note||'جاري تحميل برنامج الولاء…'}</p></section>;
   const join=async()=>{if(busy)return;setBusy(true);setNote('');try{const result=await window.nargisJoinStoreLoyalty(id);if(mounted.current&&result==='joined'){setNote('تم الانضمام لبرنامج الولاء. جاري تحديث رصيدك…');setData({state:'loading'});setRevision(n=>n+1)}else if(mounted.current&&result!=='signed-out'){setNote('لم نتمكن من تأكيد الانضمام. حدّث الحالة وحاول مرة أخرى.')}}catch{if(mounted.current)setNote('تعذر الانضمام. تأكد من إتاحة البرنامج وحاول مرة أخرى.')}finally{if(mounted.current)setBusy(false)}};
   return <section className="panel" data-store-loyalty="true" aria-busy={busy}><h2>كارت الولاء</h2>{data.state==='error'?<><p role="status">تعذر تحميل برنامج الولاء.</p><button className="btn secondary" type="button" onClick={()=>{setNote('');setRevision(n=>n+1)}}>حاول مرة تانية</button></>:<><p>{data.program.reward} بعد {data.program.target} أختام</p>{data.state==='joined'?<><p>رصيدك: {data.member.balance} / {data.program.target}</p><a className="btn secondary" href="#loyalty">كارتك</a></>:<>{data.state==='signed-out'&&<p>سجّل الدخول أولًا للانضمام، وبعدها تقدر تتابع رصيد أختامك من كارت الولاء.</p>}<button className="btn secondary" type="button" disabled={busy} aria-busy={busy} onClick={join}>{busy?'جاري الانضمام…':data.state==='signed-out'?'سجل دخولك للانضمام':'انضم للولاء'}</button></>}</>}{note&&<p role="status" aria-live="polite">{note}</p>}</section>;
  }
  
  function ResidentStore({active,ready,routeHash}) {
    const parts=routeHash.slice(1).split('/');
    const id=(()=>{try{return decodeURIComponent(parts[1]||'');}catch{return '__invalid__';}})();
    const itemPage=Number.isSafeInteger(Number(parts[2]))&&Number(parts[2])>=0?Math.min(Number(parts[2]),10000):0;
    const offerPage=Number.isSafeInteger(Number(parts[3]))&&Number(parts[3])>=0?Math.min(Number(parts[3]),10000):0;
    const [result,setResult]=useState({state:'loading'});
    const [retry,setRetry]=useState(0);
    const [saving,setSaving]=useState(false),[notice,setNotice]=useState('');
    const [catalogKind,setCatalogKindState]=useState(()=>residentStoreCatalogFilters.get(id)||'all');
    const setCatalogKind=kind=>{const next=['all','product','menu','service'].includes(kind)?kind:'all';rememberResidentStoreCatalogFilter(id,next);setCatalogKindState(next);};
    const ratings=useRatingSummaries(result.business?[result.business]:[],active&&ready&&result.state==='ready');
    const favoriteState=useResidentFavoriteState(result.business?[{id:result.business.id}]:[],active&&ready&&result.state==='ready',false);
    const saved=favoriteState.ids.has(String(id));
    useEffect(()=>{
      if(!active||!ready||typeof window.nargisResidentStoreData!=='function')return;
      let cancelled=false;const controller=new AbortController();setResult({state:'loading'});
      window.nargisResidentStoreData(id,itemPage,offerPage,{signal:controller.signal}).then(data=>{if(!cancelled){setResult(data);if(data.state==='ready'){window.nargisRecordStoreInteraction?.(id,'view');if(data.items.length||data.offers.length)window.nargisRecordStoreInteraction?.(id,'catalog');}}}).catch(error=>{if(!cancelled&&error?.name!=='AbortError'&&error?.code!=='NARGIS_ABORTED')setResult({state:'error'});});
      return()=>{cancelled=true;controller.abort();};
    },[active,ready,id,itemPage,offerPage,retry]);
    const detailAds=useSmartPlacements(active&&ready&&result.state==='ready',['A08'],{page:'detail',query:result.business?.name||'',category:result.business?.category_id||'',businessId:result.business?.id});
    if(!active)return null;
    const money=value=>value==null?'السعر عند التواصل':`${new Intl.NumberFormat('ar-EG',{maximumFractionDigits:2}).format(Number(value))} ج.م`;
    const pageLink=(items,offset)=>`#store/${encodeURIComponent(id)}/${items?offset:itemPage}/${items?offerPage:offset}`;
    const publicContact=window.nargisPublicContactLinks?.(result.business?.public_phone);
    const socialLinks=visibleBusinessSocialLinks(result.business?.social_links);
    const contact=()=>window.nargisRecordStoreInteraction?.(id,'contact');
    const save=async()=>{if(saving||saved||favoriteState.status==='loading')return;setSaving(true);setNotice('');try{const state=await window.nargisSaveFavorite?.(id);if(state==='saved'){favoriteState.markSaved(id);window.nargisSuccessV51?.('تم الحفظ في المفضلة');}else{setNotice(state==='signed-out'?'سجّل الدخول الأول علشان تحفظ النشاط في المفضلة.':'تعذر الحفظ، حاول مرة أخرى.');}}catch{setNotice('تعذر الحفظ، حاول مرة أخرى.')}finally{setSaving(false)}};
    const share=async()=>{const url=location.href;try{if(navigator.share)await navigator.share({title:result.business.name,url});else if(navigator.clipboard){await navigator.clipboard.writeText(url);setNotice('تم نسخ رابط النشاط.')}else setNotice('يمكنك نسخ الرابط من شريط العنوان.')}catch(e){if(e.name!=='AbortError')setNotice('تعذرت المشاركة. انسخ الرابط من شريط العنوان.')}};
    const visibleItems=(result.items||[]).filter(item=>catalogKind==='all'||item.kind===catalogKind);
    return <main className="resident-store">
      <BackLink fallback="#directory-ui"/>
      {result.state==='loading'?<div className="business-form-skeleton" aria-label="جاري تحميل النشاط"><i/><i/><i/></div>:null}
      {result.state==='error'?<section className="resident-empty" role="status"><b>تعذر تحميل النشاط</b><p>تحقق من الاتصال وحاول مرة أخرى.</p><button className="btn secondary" type="button" onClick={()=>setRetry(x=>x+1)}>حاول مرة تانية</button></section>:null}
      {result.state==='unavailable'?<section className="resident-empty"><b>النشاط غير متاح</b><p>قد يكون غير منشور حاليًا أو انتهت إتاحته.</p><a className="btn secondary" href="#directory-ui">العودة للاستكشاف</a></section>:null}
      {result.state==='ready'?<>
        <section className="resident-store-hero"><div className="commerce-store-cover">
          {result.photo?<img className="resident-store-photo" src={`data:image/jpeg;base64,${result.photo}`} alt={`صورة ${result.business.name}`} width="720" height="420"/>:<div className="resident-store-photo-fallback"><Icon name="shop" size={42}/><span>لا توجد صورة منشورة</span></div>}<div className="commerce-store-cover-actions"><button type="button" aria-label={saving?'جاري الحفظ في المفضلة':saved?'النشاط محفوظ في المفضلة':'حفظ النشاط في المفضلة'} aria-pressed={saved} aria-busy={saving||favoriteState.status==='loading'} disabled={saving||saved||favoriteState.status==='loading'} onClick={save}><Icon name="heart" size={22}/></button><button type="button" aria-label="مشاركة النشاط" onClick={share}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="6" cy="12" r="3"/><circle cx="18" cy="5" r="3"/><circle cx="18" cy="19" r="3"/><path d="m9 10 6-3M9 14l6 3"/></svg></button></div></div>
          <div className="resident-store-copy"><small>{catName(result.business.category_id)} · {areaName(result.business.area_id)}</small><div className="commerce-store-title"><h1>{result.business.name}</h1><RatingStars rating={ratings[id]}/></div><p>{result.business.description}</p><div className="resident-store-meta">{result.availabilityText?<span className="lock-availability">{result.availabilityText}</span>:null}{result.business.public_location?<span>{result.business.public_location}</span>:null}{result.business.hours_text?<span>{result.business.hours_text}</span>:null}</div>{socialLinks.length?<nav className="resident-store-socials" aria-label="روابط التواصل الاجتماعي">{socialLinks.map(link=><a key={link.key} href={link.href} target="_blank" rel="noopener noreferrer">{link.label}</a>)}</nav>:null}
            <div className="resident-store-actions">{publicContact?<><a className="btn" href={`tel:${publicContact.tel}`} onClick={contact} aria-label={`الاتصال بـ ${result.business.name}`}><Icon name="phone" size={18}/> اتصل</a><a className="btn resident-whatsapp" href={`https://wa.me/${publicContact.whatsapp}`} target="_blank" rel="noopener noreferrer" onClick={contact} aria-label={`مراسلة ${result.business.name} عبر واتساب`}>واتساب</a></>:null}<a className="resident-store-report" href={`#report/business_id/${encodeURIComponent(id)}`} aria-label={`الإبلاغ عن نشاط ${result.business.name}`}>إبلاغ</a></div>
          </div>
        {notice&&<p role="status" className="commerce-store-notice">{notice}</p>}</section>
        <section className="resident-section"><div className="resident-section-head"><div><small>معلومات منشورة من صاحب النشاط</small><h2>المنتجات والمنيو والخدمات</h2></div><span>{result.items.length}{result.hasMoreItems?'+':''}</span></div>
          {result.items.length>0&&<div className="commerce-catalog-filters" aria-label="أقسام المتجر">{[['all','كل الأقسام'],['product','منتجات'],['menu','منيو'],['service','خدمات']].filter(([kind])=>kind==='all'||result.items.some(x=>x.kind===kind)).map(([kind,label])=><button key={kind} type="button" aria-pressed={catalogKind===kind} onClick={()=>setCatalogKind(kind)}>{label}</button>)}</div>}
          {visibleItems.length?<div className="resident-store-items">{visibleItems.map(item=><article className="resident-store-item" key={item.id}><a className="resident-store-item-icon" href={`#listing/product/${item.id}`} aria-label={item.name}><ListingPhoto kind="product" id={item.id} alt={item.name} fallback={<ReferenceCategoryArt name={item.kind==='service'?'tools':item.kind==='menu'?'bowl':'store'}/>}/></a><div><small>{item.kind==='menu'?'منيو':item.kind==='service'?'خدمة':'منتج'}</small><h3><a href={`#listing/product/${item.id}`}>{item.name}</a></h3><p>{item.description}</p></div><strong>{money(item.price)}</strong></article>)}</div>:catalogKind!=='all'?<div className="resident-empty"><b>مفيش عناصر من القسم ده ضمن النتائج المعروضة</b><p>جرّب عرض كل الأقسام أو انتقل للصفحة التالية لو فيه عناصر إضافية.</p><button className="btn secondary" type="button" onClick={()=>setCatalogKind('all')}>عرض كل الأقسام</button></div>:<div className="resident-empty"><b>لا توجد منتجات أو خدمات منشورة</b><p>يمكنك التواصل مع النشاط للاستفسار.</p></div>}
          {result.itemPage>0||result.hasMoreItems?<div className="directory-pagination">{result.itemPage>0?<a className="btn secondary" href={pageLink(true,result.itemPage-1)}>السابق</a>:<span/>}{result.hasMoreItems?<a className="btn" href={pageLink(true,result.itemPage+1)}>عرض المزيد</a>:null}</div>:null}
        </section>
        <section className="resident-section"><div className="resident-section-head"><div><small>عروض حالية من النشاط</small><h2>العروض</h2></div><span>{result.offers.length}{result.hasMoreOffers?'+':''}</span></div>
          {result.offers.length?<div className="offers-grid">{result.offers.map(offer=><article className="offer-card" key={offer.id}><ListingPhoto kind="offer" id={offer.id} alt={offer.title} className="offer-card-photo" fallback={<ReferenceCategoryArt name="offer"/>}/><div className="offer-card-top"><span className="offer-tag">عرض متاح</span><Icon name="tag" size={22}/></div><h3><a href={`#listing/offer/${offer.id}`}>{offer.title}</a></h3><p>{offer.description}</p><a className="btn secondary" href={`#listing/offer/${offer.id}`}>تفاصيل العرض</a><div className="offer-prices">{offer.old_price!=null?<del>{money(offer.old_price)}</del>:null}<strong>{money(offer.price)}</strong></div>{offer.ends_at&&Number.isFinite(Date.parse(offer.ends_at))&&<small>حتى {new Date(offer.ends_at).toLocaleDateString('ar-EG')}</small>}<a className="offer-report" href={`#report/offer_id/${encodeURIComponent(offer.id)}`}>إبلاغ عن العرض</a></article>)}</div>:<div className="resident-empty"><b>لا توجد عروض متاحة حاليًا</b><p>تابع النشاط أو تواصل معه لمعرفة التفاصيل.</p></div>}
          {result.offerPage>0||result.hasMoreOffers?<div className="directory-pagination">{result.offerPage>0?<a className="btn secondary" href={pageLink(false,result.offerPage-1)}>السابق</a>:<span/>}{result.hasMoreOffers?<a className="btn" href={pageLink(false,result.offerPage+1)}>عرض المزيد</a>:null}</div>:null}
        </section>
        <SmartPlacement placement="A08" match={detailAds.ads.A08}/>
        <StoreLoyalty id={id} ready={ready}/>
        <RatingPanel business={result.business} ready={ready}/>
      </>:null}
    </main>;
  }
  return ResidentStore;
}
