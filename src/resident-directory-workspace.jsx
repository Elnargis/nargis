import { ResidentCommerceFilters } from './resident-commerce-filters.jsx';
import {homeCategories,CommerceCategoryArt,ResidentApprovedBusinessCard,useResidentFavoriteState} from './resident-catalog-shared.jsx';
import React, { useEffect, useRef, useState } from 'react';
import {SmartPlacement,useSmartPlacements,recordSearchInterest} from './smart-ads-ui.jsx';
import {useRatingSummaries,RatingStars} from './ratings.jsx';

export function createResidentDirectory(shared) {
  const {Icon,ApprovedBusinessPhoto,ContentSkeleton}=shared;
  const ApprovedBusinessCard=props=><ResidentApprovedBusinessCard {...props} Icon={Icon} ApprovedBusinessPhoto={ApprovedBusinessPhoto} RatingStars={RatingStars}/>;
  const CommerceFilters=props=><ResidentCommerceFilters {...props} Icon={Icon} CommerceCategoryArt={CommerceCategoryArt} homeCategories={homeCategories}/>;
  function ResidentDirectory({active,ready}) {
    const [q,setQ]=useState('');
    const [cat,setCat]=useState('');
    const [sort,setSort]=useState('auto');
    const [page,setPage]=useState(0);
    const [filters,setFilters]=useState([]);
    const [filtersState,setFiltersState]=useState('loading');
    const [filtersRetry,setFiltersRetry]=useState(0);
    const [specialties,setSpecialties]=useState([]);
    const [taxonomyState,setTaxonomyState]=useState('loading');
    const [taxonomyRetry,setTaxonomyRetry]=useState(0);
    const [result,setResult]=useState({state:'idle',items:[],hasMore:false,demo:false});
    const previousQuery=useRef('');
    const [refresh,setRefresh]=useState(0);
    const [areaVersion,setAreaVersion]=useState(0);
    const lastSuccessfulLoad=useRef(0);
    const lastResumeRefresh=useRef(0);
    useEffect(()=>{
      const changed=()=>{setPage(0);window.nargisDirectoryUpdate?.({page:0});setRefresh(x=>x+1);};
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
    useEffect(()=>{
      if(!active)return;
      const invalidate=event=>{
        setRefresh(value=>value+1);
        const endpoint=String(event?.detail?.endpoint||'').split('?')[0];
        if(!endpoint||endpoint==='/rest/v1/app_sections'||endpoint==='/rest/v1/rpc/admin_set_app_section_visibility')setFiltersRetry(value=>value+1);
        if(!endpoint||endpoint==='/rest/v1/business_subcategories')setTaxonomyRetry(value=>value+1);
      };
      window.addEventListener('nargis-directory-cache-invalidated',invalidate);
      return()=>window.removeEventListener('nargis-directory-cache-invalidated',invalidate);
    },[active]);
    useEffect(()=>{
      const region=document.getElementById('region');if(!region)return;
      const changed=()=>{setPage(0);window.nargisDirectoryUpdate?.({page:0});setAreaVersion(x=>x+1);};region.addEventListener('change',changed);
      return()=>region.removeEventListener('change',changed);
    },[]);
    useEffect(()=>{
      if(!active||!ready)return;
      const selection=window.nargisDirectorySelection?.();
      if(selection){setQ(selection.q||'');setCat(selection.cat||'');setSort(selection.sort||'auto');setPage(selection.page||0);}
    },[active,ready]);
    useEffect(()=>{
      if(!active||!ready)return;
      const controller=new AbortController();
      setFiltersState('loading');
      Promise.resolve().then(()=>window.nargisDirectoryFilters?.({signal:controller.signal})||[]).then(rows=>{if(!controller.signal.aborted){setFilters(Array.isArray(rows)?rows:[]);setFiltersState('ready');}}).catch(error=>{if(!controller.signal.aborted&&error?.name!=='AbortError'&&error?.code!=='NARGIS_ABORTED'){setFilters([]);setFiltersState('error');}});
      return()=>controller.abort();
    },[active,ready,filtersRetry]);
    useEffect(()=>{if(!active||!ready)return;const controller=new AbortController();setTaxonomyState('loading');Promise.resolve().then(()=>window.nargisDirectorySpecialties({signal:controller.signal})).then(rows=>{if(!controller.signal.aborted){setSpecialties(rows);setTaxonomyState('ready');}}).catch(error=>{if(!controller.signal.aborted&&error?.name!=='AbortError'&&error?.code!=='NARGIS_ABORTED')setTaxonomyState('error');});return()=>controller.abort();},[active,ready,taxonomyRetry]);
    useEffect(()=>{
      if(!active||!ready||typeof window.nargisDirectoryPage!=='function')return;
      let cancelled=false;
      const controller=new AbortController();
      const area=document.getElementById('region')?.value||'all';
      const requestKey=JSON.stringify([q,cat,sort,page,area]);
      const delay=q.trim()&&q!==previousQuery.current?400:0;previousQuery.current=q;
      setResult(old=>{
        const cached=window.nargisDirectoryCachedPage?.({q,cat,sort,page,area});
        if(cached)return {state:'ready',...cached,queryKey:q,requestKey,refreshing:true,refreshError:false};
        return old.state==='ready'&&old.requestKey===requestKey
          ?{...old,refreshing:true,refreshError:false}
          :{state:'loading',items:[],listings:[],posts:[],hasMore:false,demo:false,queryKey:q,requestKey};
      });
      const timer=window.setTimeout(()=>window.nargisDirectoryPage({q,cat,sort,page,area,signal:controller.signal})
        .then(data=>{if(!cancelled&&data){lastSuccessfulLoad.current=Date.now();setResult({state:'ready',...data,queryKey:q,requestKey,refreshing:false,refreshError:false});}})
        .catch(error=>{if(cancelled||error?.name==='AbortError'||error?.code==='NARGIS_ABORTED')return;setResult(old=>old.state==='ready'&&old.requestKey===requestKey
          ?{...old,refreshing:false,refreshError:true}
          :{state:'error',items:[],listings:[],posts:[],hasMore:false,demo:false,queryKey:q,requestKey});}),delay);
      return()=>{cancelled=true;window.clearTimeout(timer);controller.abort();window.nargisCancelDirectoryPage?.();};
    },[active,ready,q,cat,sort,page,refresh,areaVersion]);
    useEffect(()=>{if(!active||!ready||!q.trim()||page!==0||result.state!=='ready'||result.demo||result.queryKey!==q)return;const timer=setTimeout(()=>recordSearchInterest(q),850);return()=>clearTimeout(timer);},[active,ready,q,page,result,areaVersion]);
    const ratings=useRatingSummaries(result.items,active&&ready&&result.state==='ready'&&!result.demo);
    const favoriteState=useResidentFavoriteState(result.items,active&&ready,result.state==='ready',result.demo);
    const categoryLabel=specialties.find(x=>x.id===cat)?.name||filters.find(x=>x[0]===cat)?.[1]||cat;
    const categoryMode=!!cat&&!q.trim();
    const directoryAds=useSmartPlacements(active&&ready,categoryMode?['A07']:['A04','A05'],{page:categoryMode?'category':'search',query:q,category:categoryLabel});
    const organicCount=(result.listings?.length||0)+result.items.length+(result.posts?.length||0);
    const middle=organicCount>3?directoryAds.ads.A05:null;
    if(!active)return null;
    return <div className="resident-directory">
      <header className="directory-heading directory-compact"><div><h1>استكشف النرجس</h1><p>المحلات والخدمات القريبة منك</p></div></header>
      <form className="directory-search" role="search" onSubmit={e=>{e.preventDefault();setPage(0);window.nargisDirectoryUpdate?.({q,cat,sort,page:0});setRefresh(x=>x+1);}}><Icon name="search" size={21}/><input type="search" maxLength="80" value={q} onChange={e=>{const value=e.target.value;setQ(value);setPage(0);window.nargisDirectoryUpdate?.({q:value,cat,sort,page:0});}} aria-label="ابحث عن نشاط أو منتج أو خدمة" placeholder="اسم محل، منتج، أو خدمة"/>{q.trim()?<button type="button" aria-label="مسح البحث" title="مسح البحث" onClick={()=>{setQ('');setPage(0);window.nargisDirectoryUpdate?.({q:'',cat,sort,page:0});}}><Icon name="x" size={18}/></button>:<button type="submit" aria-label="تحديث النتائج"><Icon name="search" size={20}/></button>}</form>
      <div className="commerce-result-toolbar"><h2>{q?'نتائج البحث عن «'+q+'»':'الأنشطة'}</h2><CommerceFilters cat={cat} sort={sort} filters={filters} filtersState={filtersState} retryFilters={()=>setFiltersRetry(x=>x+1)} specialties={specialties} taxonomyState={taxonomyState} retry={()=>setTaxonomyRetry(x=>x+1)} onApply={(value,order)=>{setCat(value);setSort(order);setPage(0);window.nargisDirectoryUpdate?.({q,cat:value,sort:order,page:0})}}/></div>
      {result.state==='ready'&&!result.demo&&<SmartPlacement placement={categoryMode?'A07':'A04'} match={directoryAds.ads[categoryMode?'A07':'A04']}/>}
      {ratings.error&&<p className="resident-rating-error" role="alert">تعذر تحميل التقييمات حاليًا. <button type="button" onClick={ratings.retry}>إعادة المحاولة</button></p>}
      {result.state==='loading'?<div className="directory-result-grid" role="status" aria-label="جاري تحميل النتائج">{[0,1,2,3].map(i=><ContentSkeleton key={i}/>)}</div>:null}
      {result.refreshing?<p className="directory-refresh-status" role="status">جاري تحديث النتائج…</p>:null}
      {result.refreshError?<p className="directory-refresh-status" role="status">تعذر تحديث النتائج؛ بنعرض آخر نتائج متاحة.</p>:null}
      {result.state==='error'?<section className="role-home-message" role="status"><b>تعذر تحميل النتائج</b><p>راجع اتصال الإنترنت وحاول مرة أخرى.</p><button className="btn secondary" onClick={()=>setRefresh(x=>x+1)} type="button">حاول مرة تانية</button></section>:null}
      {result.state==='ready'&&result.listings?.length?<section className="v51-search-section"><h2>المنتجات والخدمات والعروض</h2><div className="v51-search-results">{result.listings.map((x,i)=><React.Fragment key={x.type+x.id}><article className="panel"><span className="tag">{x.type==='offer'?'عرض':'منتج أو خدمة'}</span><h3><a href={'#listing/'+x.type+'/'+x.id}>{x.title}</a></h3><p>{x.description}</p>{x.price!=null&&<strong>{new Intl.NumberFormat('ar-EG').format(x.price)} ج.م</strong>}<a className="btn secondary" href={'#store/'+x.businessId}>متوفر لدى {x.business}</a></article>{i===2&&!result.demo&&<SmartPlacement placement="A05" match={middle}/>}</React.Fragment>)}</div></section>:null}
      {result.state==='ready'&&result.items.length?<>{q&&<h2>محلات وأنشطة مطابقة</h2>}<div className="directory-result-grid">{result.items.map((row,index)=><React.Fragment key={`${row.demo?'demo-':''}${row.id}`}><ApprovedBusinessCard row={row} index={index} rating={ratings[row.id]} ratingState={ratings.error?'error':ratings.loading?'loading':'ready'} saved={favoriteState.ids.has(row.id)} favoriteState={favoriteState.status} onFavoriteSaved={favoriteState.markSaved}/>{index+(result.listings?.length||0)===2&&!result.demo&&<SmartPlacement placement="A05" match={middle}/>}</React.Fragment>)}</div></>:null}
      {result.state==='ready'&&result.posts?.length?<section className="v51-search-section"><h2>منشورات المجتمع</h2>{result.posts.map((x,index)=><React.Fragment key={x.id}><article className="panel"><span className="tag">{x.kind} · {x.area}</span><h3><a href={'#post/'+x.id}>{x.title}</a></h3></article>{index+(result.listings?.length||0)+result.items.length===2&&!result.demo&&<SmartPlacement placement="A05" match={middle}/>}</React.Fragment>)}</section>:null}
      {result.state==='ready'&&!result.items.length&&!result.listings?.length&&!result.posts?.length?<section className="resident-empty directory-empty" role="status" aria-live="polite"><b>{q.trim()?'مفيش نتائج لبحثك':cat?'مفيش أنشطة في التصنيف ده':'مفيش أنشطة منشورة حاليًا'}</b><p>{q.trim()?'ملقيناش نشاط أو منتج أو خدمة مطابقة لـ «'+q.trim()+'». جرّب كلمة أبسط أو غيّر الفلاتر.':cat?'مش ظاهر حاليًا أنشطة منشورة ضمن «'+categoryLabel+'». جرّب تصنيف تاني أو اعرض الكل.':'مفيش نتائج متاحة في الدليل دلوقتي. تقدر تحدّث النتائج أو ترجع تستكشف بعدين.'}</p><button type="button" className="btn secondary" onClick={()=>{if(q.trim()||cat){setQ('');setCat('');setPage(0);window.nargisDirectoryUpdate?.({q:'',cat:'',sort,page:0});}else{setRefresh(x=>x+1);}}}>{q.trim()||cat?'مسح البحث والفلاتر':'تحديث النتائج'}</button></section>:null}
      {result.state==='ready'&&(page>0||result.hasMore)?<div className="directory-pagination">{page>0?<button type="button" className="btn secondary" onClick={()=>{const next=Math.max(0,page-1);setPage(next);window.nargisDirectoryUpdate?.({q,cat,sort,page:next});}}>السابق</button>:<span/>}{result.hasMore&&page<100?<button type="button" className="btn" onClick={()=>{const next=page+1;setPage(next);window.nargisDirectoryUpdate?.({q,cat,sort,page:next});}}>نتائج أكثر</button>:null}</div>:null}
    </div>;
  }
  return ResidentDirectory;
}
