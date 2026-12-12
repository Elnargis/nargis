import React,{useEffect,useState} from 'react';
export const status={pending:'قيد المراجعة',quoted:'سعر الحملة جاهز',accepted:'تم قبول السعر',linked:'تم ربط الحملة',rejected:'لم يتم القبول',cancelled:'ملغي'};
export const goals=[['awareness','زيادة انتشار نشاطك'],['product','ترويج منتج أو خدمة'],['offer','ترويج عرض'],['contacts','زيادة فرص التواصل']];
export const packageCopy={reach:'ظهور في الرئيسية لسكان المنطقة',target:'ظهور مرتبط بالبحث والتخصص',plus:'جمع الانتشار والاستهداف الذكي'};
export const mediaTypes=['image/jpeg','image/png','image/webp','image/gif','video/mp4'];
export const fmt=n=>n==null?'السعر بعد المراجعة':new Intl.NumberFormat('ar-EG',{maximumFractionDigits:2}).format(Number(n))+' ج.م';
export const day=x=>new Date(x).toLocaleString('ar-EG');
export function useLoad(ready,loader,version){const [data,set]=useState({state:'loading'});useEffect(()=>{if(!ready)return;let live=true;loader().then(r=>{if(live)set(r)}).catch(()=>{if(live)set({state:'error'})});return()=>{live=false}},[ready,version]);return data}
export function Gate({data,retry}){return <section className="resident-empty">{data.state==='loading'?'جاري التحميل…':data.state==='signed-out'?<a className="btn" href="#account">تسجيل الدخول</a>:data.state==='unauthorized'?'الإدارة فقط':<><p>تعذر تحميل البيانات</p><button className="btn secondary" onClick={retry}>حاول مرة تانية</button></>}</section>}
export function Frame({back,title,description,children}){return <main className="smart-page ad-center growth-page"><a className="form-back" href={back}>‹ رجوع</a><div className="ad-center-intro"><h1>{title}</h1><p>{description}</p></div>{children}</main>}
