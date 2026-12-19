import React, { useEffect, useState } from 'react';

export const homeCategories=[
  ['restaurants','مطاعم','coffee'],['market','سوبر ماركت','basket'],['pharmacy','صيدليات','store'],['fitness','جيم','tools'],['services','خدمات منزلية','tools'],['men-salon','كوافير رجالي','store'],['women-salon','كوافير حريمي','store'],['nursery','حضانة','request'],['games','الألعاب','store'],['car_services','خدمات السيارات','tools']
];
export const homeCategorySections={restaurants:'shops',market:'shops',pharmacy:'shops',fitness:'services',services:'services','men-salon':'services','women-salon':'services',nursery:'education',games:'games',car_services:'car_services'};

const commerceArtIds=['restaurants','market','pharmacy','fitness','services','men-salon','women-salon','nursery'];
export function CommerceCategoryArt({id}){if(id==='games')return <span aria-hidden="true" className="commerce-art commerce-art-emoji">🎮</span>;if(id==='car_services')return <span aria-hidden="true" className="commerce-art commerce-art-emoji">🚗</span>;return <span aria-hidden="true" className="commerce-art" data-art={commerceArtIds.indexOf(id)}><img src="assets/hd/commerce-v4-icons.svg" alt="" width="320" height="128" decoding="async"/></span>;}

export function useResidentFavoriteState(rows,active,ready,demo) {
 const [snapshot,setSnapshot]=useState({key:'',ids:new Set(),status:'idle'});
 const [retry,setRetry]=useState(0);
 useEffect(()=>{
  const changed=()=>{setSnapshot({key:'',ids:new Set(),status:'idle'});setRetry(value=>value+1);};
  const invalidated=()=>setRetry(value=>value+1);
  window.addEventListener('nargis-auth-changed',changed);
  window.addEventListener('nargis-favorites-invalidated',invalidated);
  return()=>{window.removeEventListener('nargis-auth-changed',changed);window.removeEventListener('nargis-favorites-invalidated',invalidated);};
 },[]);
 const businessIds=Array.isArray(rows)?rows.map(row=>String(row?.id||'')).filter(Boolean):[];
 const key=businessIds.join('|');
 useEffect(()=>{
  if(!active||!ready||demo||!businessIds.length){setSnapshot({key,ids:new Set(),status:'ready'});return;}
  const controller=new AbortController();
  setSnapshot(current=>({...current,key,status:'loading'}));
  const read=window.nargisFavoriteBusinessIds;
  if(typeof read!=='function'){setSnapshot({key,ids:new Set(),status:'error'});return()=>controller.abort();}
  Promise.resolve(read(businessIds,{signal:controller.signal})).then(result=>{
   if(!controller.signal.aborted)setSnapshot({key,ids:new Set(result?.ids||[]),status:result?.signedOut?'guest':'ready'});
  }).catch(error=>{
   if(!controller.signal.aborted&&error?.name!=='AbortError'&&error?.code!=='NARGIS_ABORTED')setSnapshot({key,ids:new Set(),status:'error'});
  });
  return()=>controller.abort();
 },[key,active,ready,demo,retry]);
 const ids=snapshot.key===key?snapshot.ids:new Set();
 const status=snapshot.key===key?snapshot.status:(active&&ready?'loading':'idle');
 const markSaved=id=>setSnapshot(current=>{const next=new Set(current.key===key?current.ids:[]);next.add(String(id));return{key,ids:next,status:'ready'};});
 return {ids,status,markSaved,retry:()=>setRetry(value=>value+1)};
}

export function ResidentApprovedBusinessCard({row,index,rating,ratingState='ready',Icon,ApprovedBusinessPhoto,RatingStars,saved:storedSaved=false,favoriteState='ready',onFavoriteSaved}) {
 const [optimisticSaved,setOptimisticSaved]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const saved=storedSaved||optimisticSaved;
 useEffect(()=>{if(favoriteState==='loading'&&!storedSaved)setOptimisticSaved(false);},[favoriteState,storedSaved,row.id]);
 const href=`#${row.demo?'demo-store':'store'}/${encodeURIComponent(row.id)}`;
 const links=!row.demo?window.nargisPublicContactLinks?.(row.publicPhone):null;
 const record=()=>window.nargisRecordStoreInteraction?.(row.id,'contact');
 const save=async()=>{if(busy||saved||favoriteState==='loading')return;setOptimisticSaved(true);setBusy(true);setNotice('');try{const status=await window.nargisSaveFavorite?.(row.id);if(status==='saved'){onFavoriteSaved?.(row.id);window.nargisSuccessV51?.('تم الحفظ في المفضلة');}else{setOptimisticSaved(false);setNotice(status==='signed-out'?'سجّل الدخول الأول علشان تحفظ النشاط في المفضلة.':'تعذر الحفظ، حاول مرة أخرى.');}}catch{setOptimisticSaved(false);setNotice('تعذر الحفظ، حاول مرة أخرى.');}finally{setBusy(false);}};
 return <article className="resident-business-card lock-business-card">
  <div className="lock-card-cover"><a href={href} aria-label={'عرض '+row.name}><ApprovedBusinessPhoto businessId={row.demo?'':row.id} index={index} className="resident-business-photo"/></a>
  {!row.demo&&<button className={'lock-favorite'+(saved?' saved':'')} type="button" onClick={save} disabled={busy||saved||favoriteState==='loading'} aria-busy={busy||favoriteState==='loading'} aria-label={busy?'جاري الحفظ في المفضلة':favoriteState==='loading'?'جاري التحقق من المفضلة':saved?'محفوظ في المفضلة':'حفظ '+row.name} aria-pressed={saved}><Icon name="heart" size={20}/></button>}</div>
  <a className="resident-business-copy" href={href}><small>{row.demo?'مثال توضيحي · ليس نشاطًا حقيقيًا':row.area}</small><b>{row.name}</b><span>{row.category}</span><RatingStars rating={rating} reserve state={ratingState}/></a>
  {links?<div className="lock-card-actions"><a href={`tel:${links.tel}`} onClick={record} aria-label={`الاتصال بـ ${row.name}`}><Icon name="phone" size={15}/> اتصال</a><a href={`https://wa.me/${links.whatsapp}`} onClick={record} target="_blank" rel="noopener noreferrer" aria-label={`مراسلة ${row.name} عبر واتساب`}>واتساب</a></div>:null}
  {notice&&<small className="lock-card-notice" role="status">{notice}</small>}
 </article>;
}
