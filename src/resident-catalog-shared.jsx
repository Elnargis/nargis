import React, { useState } from 'react';

export const homeCategories=[
  ['restaurants','مطاعم','coffee'],['market','سوبر ماركت','basket'],['pharmacy','صيدليات','store'],['fitness','جيم','tools'],['services','خدمات منزلية','tools'],['men-salon','كوافير رجالي','store'],['women-salon','كوافير حريمي','store'],['nursery','حضانة','request'],['games','الألعاب','store'],['car_services','خدمات السيارات','tools']
];
export const homeCategorySections={restaurants:'shops',market:'shops',pharmacy:'shops',fitness:'services',services:'services','men-salon':'services','women-salon':'services',nursery:'education',games:'games',car_services:'car_services'};

const commerceArtIds=['restaurants','market','pharmacy','fitness','services','men-salon','women-salon','nursery'];
export function CommerceCategoryArt({id}){if(id==='games')return <span aria-hidden="true" className="commerce-art commerce-art-emoji">🎮</span>;if(id==='car_services')return <span aria-hidden="true" className="commerce-art commerce-art-emoji">🚗</span>;return <span aria-hidden="true" className="commerce-art" data-art={commerceArtIds.indexOf(id)}><img src="assets/hd/commerce-v4-icons.svg" alt="" width="320" height="128" decoding="async"/></span>;}

export function ResidentApprovedBusinessCard({row,index,rating,Icon,ApprovedBusinessPhoto,RatingStars}) {
 const [saved,setSaved]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const href=`#${row.demo?'demo-store':'store'}/${encodeURIComponent(row.id)}`;
 const links=!row.demo?window.nargisPublicContactLinks?.(row.publicPhone):null;
 const record=()=>window.nargisRecordStoreInteraction?.(row.id,'contact');
 const save=async()=>{if(busy||saved)return;setSaved(true);setBusy(true);setNotice('');try{const status=await window.nargisSaveFavorite?.(row.id);if(status==='saved'){window.nargisSuccessV51?.('تم الحفظ في المفضلة');}else{setSaved(false);if(status!=='signed-out')setNotice('تعذر الحفظ، حاول مرة أخرى.');}}catch{setSaved(false);setNotice('تعذر الحفظ، حاول مرة أخرى.');}finally{setBusy(false);}};
 return <article className="resident-business-card lock-business-card">
  <div className="lock-card-cover"><a href={href} aria-label={'عرض '+row.name}><ApprovedBusinessPhoto businessId={row.demo?'':row.id} index={index} className="resident-business-photo"/></a>
  {!row.demo&&<button className={'lock-favorite'+(saved?' saved':'')} type="button" onClick={save} disabled={busy||saved} aria-label={saved?'محفوظ في المفضلة':'حفظ '+row.name} aria-pressed={saved}><Icon name="heart" size={20}/></button>}</div>
  <a className="resident-business-copy" href={href}><small>{row.demo?'مثال توضيحي · ليس نشاطًا حقيقيًا':row.area}</small><b>{row.name}</b><span>{row.category}</span><RatingStars rating={rating} reserve/></a>
  {links?<div className="lock-card-actions"><a href={`tel:${links.tel}`} onClick={record} aria-label={`الاتصال بـ ${row.name}`}><Icon name="phone" size={15}/> اتصال</a><a href={`https://wa.me/${links.whatsapp}`} onClick={record} target="_blank" rel="noopener noreferrer" aria-label={`مراسلة ${row.name} عبر واتساب`}>واتساب</a></div>:null}
  {notice&&<small className="lock-card-notice" role="status">{notice}</small>}
 </article>;
}
