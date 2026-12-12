import React, { useEffect, useState } from 'react';

const maintenanceIcons={
 wrench:<path d="M14.7 6.3a4.5 4.5 0 0 0-5.9 5.9L3 18l3 3 5.8-5.8a4.5 4.5 0 0 0 5.9-5.9L15 12l-3-3z"/>,
 siren:<path d="M7 18v-6a5 5 0 0 1 10 0v6M3 18h18v3H3zM12 2v2M4 6l2 2m14-2-2 2"/>,
 shop:<path d="M3 9l3-6h12l3 6v3a3 3 0 0 1-4.5 2.6 3 3 0 0 1-4.5 0 3 3 0 0 1-4.5 0A3 3 0 0 1 3 12zM5 15v6h14v-6M10 21v-6h4v6"/>,
 arrow:<path d="M20 12H4m7-7-7 7 7 7"/>
};
function MaintenanceIcon({name,size=20}){return <svg aria-hidden="true" focusable="false" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{maintenanceIcons[name]}</svg>}
export function ResidentMaintenance({ready}){
 const [enabled,setEnabled]=useState(false);
 useEffect(()=>{if(!ready)return;let cancelled=false;window.nargisVisibleSectionIds?.().then(ids=>{if(!cancelled)setEnabled(ids.includes('services'));}).catch(()=>{if(!cancelled)setEnabled(false);});return()=>{cancelled=true;};},[ready]);
 if(!ready||!enabled)return null;
 return <main className="react-legacy-maintenance" data-react-maintenance="true"><section className="video-intro"><div className="video-kicker">مساحتنا المشتركة</div><h1>خدمات الصيانة</h1><p>صنايعية وخدمات قريبة منك في النرجس.</p></section>{[
 ['#category/services','wrench',32,'دليل الصنايعية','استكشف خدمات الصيانة'],
 ['#community/urgent','siren',30,'الحقني','طلبات الخدمات العاجلة'],
 ['#urgent-now','shop',30,'متاح دلوقتي','الخدمات المتاحة حاليًا']
 ].map(([href,icon,size,title,description])=><a className="video-maint-card" href={href} key={href}><MaintenanceIcon name={icon} size={size}/><span>{title}<small>{description}</small></span><MaintenanceIcon name="arrow"/></a>)}<a className="btn video-wide" href="#publish">انشر طلبك أو نشاطك</a></main>;
}
