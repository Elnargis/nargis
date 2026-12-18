import {homeCategories,homeCategorySections,CommerceCategoryArt,ResidentApprovedBusinessCard,useResidentFavoriteState} from './resident-catalog-shared.jsx';
import React, { useEffect, useRef, useState } from 'react';
import {SmartPlacement,useSmartPlacements,installSmartCommunityAds} from './smart-ads-ui.jsx';
import {useRatingSummaries,RatingStars} from './ratings.jsx';

installSmartCommunityAds();

export function createResidentHome(shared) {
  const {Icon,ApprovedBusinessPhoto}=shared;
  const ApprovedBusinessCard=props=><ResidentApprovedBusinessCard {...props} Icon={Icon} ApprovedBusinessPhoto={ApprovedBusinessPhoto} RatingStars={RatingStars}/>;
  function ResidentHome({active,ready,installSlotRef}) {
    const [feed,setFeed]=useState({state:'loading',rows:[],demo:false,error:false});
    const [visibleSections,setVisibleSections]=useState(()=>{const ids=window.nargisCachedVisibleSectionIds?.();return Array.isArray(ids)?new Set(ids):null;});
    const [sectionsError,setSectionsError]=useState(false);
    const [sectionsSlow,setSectionsSlow]=useState(false);
    const lastSuccessfulHomeLoad=useRef(0);
    const lastSuccessfulSectionsLoad=useRef(0);
    const lastResumeRefresh=useRef(0);
    const forceRefreshRef=useRef(false);
    const [homeReload,setHomeReload]=useState(0);
    const [sectionsReload,setSectionsReload]=useState(0);
    const [areaVersion,setAreaVersion]=useState(0);
    useEffect(()=>{const changed=()=>{setHomeReload(x=>x+1);setSectionsReload(x=>x+1);};window.addEventListener('nargis-demo-change',changed);return()=>window.removeEventListener('nargis-demo-change',changed);},[]);
    useEffect(()=>{
      const region=document.getElementById('region');
      if(!region)return;
      const changed=()=>setHomeReload(x=>x+1);
      region.addEventListener('change',changed);
      return()=>region.removeEventListener('change',changed);
    },[]);
    useEffect(()=>{
      const businessEndpoints=new Set(['/rest/v1/businesses','/rest/v1/rpc/merchant_soft_delete_business','/rest/v1/rpc/merchant_restore_business','/rest/v1/rpc/set_business_control_v1']);
      const sectionEndpoints=new Set(['/rest/v1/app_sections','/rest/v1/rpc/admin_set_app_section_visibility']);
      const invalidate=event=>{
        const endpoint=String(event?.detail?.endpoint||'').split('?')[0];
        if(!endpoint){setHomeReload(value=>value+1);setSectionsReload(value=>value+1);return;}
        if(businessEndpoints.has(endpoint))setHomeReload(value=>value+1);
        if(sectionEndpoints.has(endpoint))setSectionsReload(value=>value+1);
      };
      window.addEventListener('nargis-data-cache-invalidated',invalidate);
      return()=>window.removeEventListener('nargis-data-cache-invalidated',invalidate);
    },[]);
    useEffect(()=>{
      if(!active||!ready||typeof window.nargisHomeFeed!=='function')return;
      const controller=new AbortController();
      setFeed(old=>({...old,state:old.rows.length?'ready':'loading',error:false}));
      const force=forceRefreshRef.current;
      window.nargisHomeFeed(force,{signal:controller.signal}).then(result=>{if(!controller.signal.aborted){lastSuccessfulHomeLoad.current=Date.now();setFeed({state:'ready',rows:result.rows,demo:result.demo,error:false});}})
        .catch(error=>{if(!controller.signal.aborted&&error?.name!=='AbortError'&&error?.code!=='NARGIS_ABORTED')setFeed(old=>({...old,state:old.rows.length?'ready':'error',error:true}));});
      return()=>controller.abort();
    },[active,ready,homeReload,areaVersion]);
    useEffect(()=>{
      if(!active||!ready||typeof window.nargisVisibleSectionIds!=='function')return;
      const controller=new AbortController(),force=forceRefreshRef.current;
      const pending=window.nargisVisibleSectionIds(force,{signal:controller.signal});
      forceRefreshRef.current=false;
      pending.then(ids=>{if(!controller.signal.aborted){lastSuccessfulSectionsLoad.current=Date.now();setVisibleSections(new Set(ids));setSectionsError(false);setSectionsSlow(false);}})
       .catch(error=>{if(!controller.signal.aborted&&error?.name!=='AbortError'&&error?.code!=='NARGIS_ABORTED')setSectionsError(true);});
      return()=>controller.abort();
    },[active,ready,sectionsReload]);
    useEffect(()=>{const refresh=()=>{const now=Date.now();const refreshHome=now-lastSuccessfulHomeLoad.current>=60000;const refreshSections=now-lastSuccessfulSectionsLoad.current>=60000;if((refreshHome||refreshSections)&&now-lastResumeRefresh.current>=1000){lastResumeRefresh.current=now;if(refreshHome)setHomeReload(value=>value+1);if(refreshSections)setSectionsReload(value=>value+1);}};const visible=()=>{if(document.visibilityState==='visible')refresh();};window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',visible);return()=>{window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',visible);};},[]);
    useEffect(()=>{if(!active||!ready||visibleSections)return;const timer=setTimeout(()=>setSectionsSlow(true),4000);return()=>clearTimeout(timer);},[active,ready,visibleSections,sectionsReload]);
    const retryHome=()=>{forceRefreshRef.current=true;setHomeReload(x=>x+1);setSectionsReload(x=>x+1);};
    const ratingFeed=useRatingSummaries(feed.rows,active&&ready&&feed.state==='ready'&&!feed.demo);const ratings=ratingFeed.values;
    const favoriteState=useResidentFavoriteState(feed.rows,active&&ready,feed.state==='ready',feed.demo);
    const homeAds=useSmartPlacements(active&&ready,['A01','A02','A03'],{page:'home'});
    if(!active)return null;
    const search=e=>{e.preventDefault();const q=String(new FormData(e.currentTarget).get('q')||'').trim();window.nargisOpenDirectory?.(q);};
    const openCategory=id=>{
      if(id==='offers'){location.hash='#offers-ui';return;}
      window.nargisOpenDirectory?.('',id);
    };
    const visibleHomeCategories=visibleSections?homeCategories.filter(([id])=>visibleSections.has(homeCategorySections[id])):[];
    return <div className="resident-home" aria-label="اكتشف النرجس">
      <form className="resident-search" role="search" onSubmit={search}>
        <Icon name="search" size={21}/><input name="q" type="search" maxLength="80" aria-label="ابحث عن محل أو منتج أو خدمة" placeholder="بتدور على محل أو خدمة؟"/>
        <button type="submit" aria-label="بحث"><Icon name="search" size={20}/></button>
      </form>
      <div className="resident-install-slot" ref={installSlotRef}/>
      {homeAds.ads.A01&&<SmartPlacement placement="A01" match={homeAds.ads.A01}/>}
      {visibleSections?.has('offers')?<a className="resident-offer-link" href="#offers-ui">
        <img src="assets/hd/commerce-v4-market.svg" alt="" width="224" height="149" fetchPriority="high" decoding="async"/>
        <span className="resident-offer-copy"><b>كل احتياجاتك<br/><strong>أقرب مما تتخيل</strong></b><small>محلات ومطاعم وخدمات وعروض في منطقتك</small></span>
        <span className="resident-offer-action">استكشف منطقتك ←</span>
      </a>:null}
      <section className="resident-section">
        <div className="resident-section-head"><h2>الأقسام</h2><a href="#directory-ui">عرض الكل <span aria-hidden="true">‹</span></a></div>
        {sectionsError&&<p className="resident-load-error" role="alert">تعذر تحميل الأقسام. البيانات السابقة محفوظة إن وُجدت. <button type="button" onClick={retryHome}>إعادة المحاولة</button></p>}
        {!visibleSections&&!sectionsError&&<p className="resident-load-status" role="status">جاري تحميل الأقسام…</p>}
        <div className="resident-category-grid">{visibleSections?visibleHomeCategories.map(([id,label,art],i)=><button type="button" key={`${id}-${art}`} className={`resident-category tone-${i+1}`} onClick={()=>openCategory(id)}><span className="resident-category-art">{id==='games'?'🎮':id==='car_services'?'🚗':<CommerceCategoryArt id={id}/>}</span><b>{label}</b></button>):Array.from({length:8},(_,i)=><div key={`section-skeleton-${i}`} className="resident-category resident-category-skeleton" aria-hidden="true"><span className="resident-category-art"/><b/></div>)}</div>
        {sectionsSlow&&!visibleSections&&<p className="resident-load-status" role="status">الاتصال بطيء، ما زلنا نحمّل…</p>}
      </section>
      <SmartPlacement placement="A02" match={homeAds.ads.A02}/>
      {ratingFeed.error&&<p className="resident-rating-error" role="alert">تعذر تحميل التقييمات حاليًا. <button type="button" onClick={ratingFeed.retry}>إعادة المحاولة</button></p>}
      {feed.error&&<p className="resident-load-error" role="alert">تعذر تحديث المحلات. {feed.rows.length?'نعرض آخر بيانات تم تحميلها بنجاح.':'حاول إعادة التحميل.'} <button type="button" onClick={retryHome}>إعادة المحاولة</button></p>}
      {feed.state==='ready'&&!feed.demo&&(feed.rows.length>0?<section className="resident-section resident-featured">
        <div className="resident-section-head"><h2>محلات قريبة منك</h2><a href="#directory-ui">عرض الكل</a></div>
        <div className="resident-business-grid">{feed.rows.map((row,i)=><ApprovedBusinessCard row={row} index={i} rating={ratings[row.id]} ratingState={ratingFeed.error?'error':ratingFeed.loading?'loading':'ready'} saved={favoriteState.ids.has(row.id)} favoriteState={favoriteState.status} onFavoriteSaved={favoriteState.markSaved} key={row.id}/>)}</div>
      </section>:<section className="resident-section resident-empty-state" aria-live="polite"><span aria-hidden="true">⌂</span><div><h2>لسه مفيش أنشطة منشورة هنا</h2><p>تقدر تستكشف كل الأدلة أو ترجع لاحقًا لما تنضم أنشطة جديدة لمنطقتك.</p><a href="#directory-ui">استكشف كل الأنشطة</a></div></section>)}
      <SmartPlacement placement="A03" match={homeAds.ads.A03}/>
      <section className="community-hub" aria-label="مجتمع النرجس">
        <div className="resident-section-head"><h2>مجتمع النرجس</h2></div>
        {visibleSections?.has('requests')?<a className="community-request-hero" href="#community/requests"><div><b>مين عنده؟</b><span>اسأل جيرانك عن منتج أو خدمة</span><strong>شوف الطلبات ‹</strong></div><img src="assets/hd/request.webp" alt="" width="508" height="347" loading="lazy"/></a>:null}
        <div className="community-hub-grid">{[['used','بيع وشراء المستعمل','used'],['news','أخبار المنطقة','news'],['lost','المفقودات والمعثورات','request'],['urgent','خدمات عاجلة','tools'],['jobs','فرص العمل','store'],['community','مبادرات الجيران','basket']].filter(([route])=>visibleSections?.has(route==='urgent'?'requests':route)).map(([route,label,art])=><a href={'#community/'+route} key={route}><img src={'assets/hd/'+art+'.webp'} alt="" width="508" height="320" loading="lazy"/><b>{label}</b><span aria-hidden="true">‹</span></a>)}</div>
      </section>
      <footer className="resident-home-footer"><b>النرجس</b><span>دليلك المحلي لحياة أقرب</span><a href="#account">الحساب والخصوصية</a></footer>
    </div>;
  }
  return ResidentHome;
}
