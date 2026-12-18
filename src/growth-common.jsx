import React,{useEffect,useState} from 'react';
export const status={pending:'قيد المراجعة',quoted:'سعر الحملة جاهز',accepted:'تم قبول السعر',linked:'تم ربط الحملة',rejected:'لم يتم القبول',cancelled:'ملغي'};
export const goals=[['awareness','زيادة انتشار نشاطك'],['product','ترويج منتج أو خدمة'],['offer','ترويج عرض'],['contacts','زيادة فرص التواصل']];
export const packageCopy={reach:'ظهور في الرئيسية لسكان المنطقة',target:'ظهور مرتبط بالبحث والتخصص',plus:'جمع الانتشار والاستهداف الذكي'};
export const mediaTypes=['image/jpeg','image/png','image/webp','image/gif','video/mp4'];
export const fmt=n=>n==null?'السعر بعد المراجعة':new Intl.NumberFormat('ar-EG',{maximumFractionDigits:2}).format(Number(n))+' ج.م';
export const day=x=>new Date(x).toLocaleString('ar-EG');
export function useLoad(ready,loader,version,cacheKey=null,timeoutMs=0){
 const readCache=()=>cacheKey&&typeof window!=='undefined'?window.nargisAdminReadCacheGet?.(cacheKey)||null:null;
 const [data,set]=useState(()=>readCache()||{state:'loading'}),[cacheRevision,setCacheRevision]=useState(0);
 useEffect(()=>{if(!cacheKey)return;const invalidate=e=>{if(e.detail?.key===cacheKey)setCacheRevision(x=>x+1)};window.addEventListener('nargis-admin-cache-invalidated',invalidate);return()=>window.removeEventListener('nargis-admin-cache-invalidated',invalidate)},[cacheKey]);
 useEffect(()=>{
  if(!ready)return;
  let live=true,timer;const controller=new AbortController();
  const cached=readCache();
  const onUpdated=e=>{if(live&&e.detail?.key===cacheKey&&e.detail?.data)set(e.detail.data)};
  if(cacheKey)window.addEventListener('nargis-admin-data-updated',onUpdated);
  const task=Promise.resolve().then(()=>loader(controller.signal));
  const guarded=Number.isFinite(timeoutMs)&&timeoutMs>0?Promise.race([task,new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(new Error('ADMIN_READ_TIMEOUT'))},timeoutMs)})]):task;
  guarded.then(r=>{if(live)set(r)}).catch(error=>{if(live&&!cached&&error?.code!=='NARGIS_STALE_READ'&&error?.name!=='AbortError'&&error?.code!=='NARGIS_ABORTED')set({state:'error'})}).finally(()=>clearTimeout(timer));
  return()=>{live=false;clearTimeout(timer);controller.abort();if(cacheKey)window.removeEventListener('nargis-admin-data-updated',onUpdated)};
 },[ready,version,cacheKey,timeoutMs,cacheRevision]);
 return data;
}
export function Gate({data,retry}){return <section className="resident-empty">{data.state==='loading'?'جاري التحميل…':data.state==='signed-out'?<a className="btn" href="#account">تسجيل الدخول</a>:data.state==='unauthorized'?'الإدارة فقط':<><p>تعذر تحميل البيانات</p><button className="btn secondary" onClick={retry}>حاول مرة تانية</button></>}</section>}
export function Frame({back,title,description,children}){return <main className="smart-page ad-center growth-page"><a className="form-back" href={back}>‹ رجوع</a><div className="ad-center-intro"><h1>{title}</h1><p>{description}</p></div>{children}</main>}
