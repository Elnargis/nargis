import React, { useEffect, useState } from 'react';
import {SmartPlacement,useSmartPlacements} from './smart-ads-ui.jsx';
import {ListingPhoto} from './listing-photo-v5.jsx';

export function createResidentOffers(shared) {
  const {Icon,ContentSkeleton,ReferenceCategoryArt}=shared;
  function ResidentOffers({active,ready}) {
    const [feed,setFeed]=useState({state:'loading',offers:[],demo:false});
    const [refresh,setRefresh]=useState(0);
    const [query,setQuery]=useState(''),[cat,setCat]=useState(''),[page,setPage]=useState(0);
    const [offerCategories,setOfferCategories]=useState([]);
    const [areaVersion,setAreaVersion]=useState(0);
    const lastSuccessfulLoad=React.useRef(0);
    const lastResumeRefresh=React.useRef(0);
    useEffect(()=>{
      const changed=()=>setRefresh(x=>x+1);
      const refreshOnResume=()=>{
        const now=Date.now(),cooldown=lastSuccessfulLoad.current?60000:15000;
        if(now-lastSuccessfulLoad.current<cooldown||now-lastResumeRefresh.current<1000)return;
        lastResumeRefresh.current=now;
        setRefresh(x=>x+1);
      };
      const visible=()=>{if(document.visibilityState==='visible')refreshOnResume();};
      window.addEventListener('nargis-demo-change',changed);
      window.addEventListener('focus',refreshOnResume);
      document.addEventListener('visibilitychange',visible);
      return()=>{window.removeEventListener('nargis-demo-change',changed);window.removeEventListener('focus',refreshOnResume);document.removeEventListener('visibilitychange',visible);};
    },[]);
    useEffect(()=>{const region=document.getElementById('region');if(!region)return;const changed=()=>{setPage(0);setAreaVersion(x=>x+1);};region.addEventListener('change',changed);return()=>region.removeEventListener('change',changed);},[]);
    useEffect(()=>{
      const endpoints=new Set(['/rest/v1/offers','/rest/v1/businesses','/rest/v1/catalog_items','/rest/v1/app_sections','/rest/v1/rpc/admin_set_app_section_visibility','/rest/v1/rpc/merchant_soft_delete_business','/rest/v1/rpc/merchant_restore_business','/rest/v1/rpc/set_business_control_v1']);
      const invalidate=event=>{
        const endpoint=String(event?.detail?.endpoint||'').split('?')[0];
        if(!endpoint||endpoints.has(endpoint)){setPage(0);setRefresh(value=>value+1);}
      };
      window.addEventListener('nargis-data-cache-invalidated',invalidate);
      return()=>window.removeEventListener('nargis-data-cache-invalidated',invalidate);
    },[]);
    useEffect(()=>{if(!active||!ready)return;const controller=new AbortController();Promise.resolve().then(()=>window.nargisOfferCategories?.({signal:controller.signal})||[]).then(rows=>{if(!controller.signal.aborted)setOfferCategories(Array.isArray(rows)?rows:[]);}).catch(error=>{if(!controller.signal.aborted)setOfferCategories([]);});return()=>controller.abort();},[active,ready,refresh]);
    useEffect(()=>{
      if(!active||!ready||typeof window.nargisOffersFeed!=='function')return;
      const controller=new AbortController();setFeed(old=>({...old,state:'loading'}));
      const timer=setTimeout(()=>window.nargisOffersFeed({q:query,cat,page,signal:controller.signal}).then(data=>{if(!controller.signal.aborted){lastSuccessfulLoad.current=Date.now();setFeed({state:'ready',...data});}})
        .catch(()=>{if(!controller.signal.aborted)setFeed({state:'error',offers:[],demo:false});}),180);
      return()=>{clearTimeout(timer);controller.abort();};
    },[active,ready,refresh,areaVersion,query,cat,page]);
    const offerAds=useSmartPlacements(active&&ready,['A06'],{page:'offers',query,category:cat});
    if(!active||feed.state==='ready'&&feed.disabled)return null;
    const money=value=>value==null?'السعر عند التواصل':`${new Intl.NumberFormat('ar-EG',{maximumFractionDigits:2}).format(Number(value))} ج.م`;
    return <div className="resident-offers">
      <section className="offers-heading"><div><h1>العروض</h1><p>عروض وخصومات من محلات منطقتك</p></div><span><Icon name="tag" size={26}/></span></section>
      <form className="directory-search" role="search" onSubmit={e=>{e.preventDefault();setRefresh(x=>x+1)}}><Icon name="search" size={21}/><input type="search" maxLength={80} aria-label="ابحث في العروض" placeholder="ابحث عن عرض أو منتج" value={query} onChange={e=>{setQuery(e.target.value);setPage(0)}}/></form>
      <div className="commerce-offer-filters" aria-label="تصنيف العروض">{[{id:'',label:'الكل'},...offerCategories].map(x=><button key={x.id} type="button" aria-pressed={cat===x.id} onClick={()=>{setCat(x.id);setPage(0)}}><Icon name={x.id==='services'?'wrench':x.id==='shops'?'shop':'tag'} size={21}/><span>{x.label}</span></button>)}</div>
      {feed.state==='ready'&&!feed.demo&&<SmartPlacement placement="A06" match={offerAds.ads.A06}/>}
      {feed.state==='loading'?<div className="offers-grid" role="status" aria-label="جاري تحميل العروض">{[0,1,2].map(i=><ContentSkeleton key={i} kind="offer"/>)}</div>:null}
      {feed.state==='error'?<section className="role-home-message" role="status"><b>تعذر تحميل العروض</b><p>تحقق من الاتصال وحاول مرة أخرى.</p><button type="button" className="btn secondary" onClick={()=>setRefresh(x=>x+1)}>حاول مرة تانية</button></section>:null}
      {feed.state==='ready'&&feed.offers.length?<><div className="resident-section-head"><h2>{feed.demo?'أمثلة توضيحية فقط':'أحدث العروض في منطقتك'}</h2></div><div className="offers-grid">{feed.offers.map((offer,index)=><article className="offer-card" key={`${feed.demo?'demo-':''}${offer.id}`}><a href={offer.url} aria-label={offer.title}><ListingPhoto kind="offer" id={feed.demo?'':offer.id} alt={offer.title} className="offer-card-photo" fallback={<ReferenceCategoryArt name="offer"/>}/></a><div className="offer-card-content"><div className="offer-card-top"><span className="offer-tag">{feed.demo?'مثال توضيحي':Number(offer.oldPrice)>Number(offer.price)&&offer.price!=null&&Number(offer.price)>=0?`خصم ${Math.round((1-Number(offer.price)/Number(offer.oldPrice))*100)}%`:'عرض متاح'}</span><Icon name="tag" size={22}/></div><h2><a href={offer.url}>{offer.title}</a></h2><p>{offer.description}</p><div className="offer-card-business"><span><Icon name="shop" size={17}/></span><b>{offer.business}</b><small>{offer.area}</small></div><div className="offer-prices">{offer.oldPrice!=null?<del>{money(offer.oldPrice)}</del>:null}<strong>{money(offer.price)}</strong></div>{offer.endsAt&&Number.isFinite(Date.parse(offer.endsAt))&&<small className="commerce-offer-expiry">حتى {new Date(offer.endsAt).toLocaleDateString('ar-EG')}</small>}<div className="offer-card-actions"><a className="btn" href={offer.url}>تفاصيل العرض</a>{offer.report?<a className="offer-report" href={offer.report}>إبلاغ عن العرض</a>:null}</div></div></article>)}</div></>:null}
      {feed.state==='ready'&&(page>0||feed.hasMore)&&<div className="directory-pagination">{page>0?<button className="btn secondary" onClick={()=>setPage(x=>x-1)}>السابق</button>:<span/>}{feed.hasMore&&page<100&&<button className="btn" onClick={()=>setPage(x=>x+1)}>عرض المزيد</button>}</div>}
      {feed.state==='ready'&&!feed.offers.length?<section className="resident-empty"><b>مفيش عروض متاحة حاليًا</b><p>ارجع لاحقًا أو استكشف الأنشطة المنشورة في منطقتك.</p><a href="#directory-ui" className="btn secondary">استكشف الأنشطة</a></section>:null}
    </div>;
  }
  return ResidentOffers;
}
