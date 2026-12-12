import React,{useEffect,useState} from 'react';
import {RatingStars} from './ratings.jsx';
export function RatingFeedback({role,ready,routeHash}){
 const id=role==='control'?null:routeHash.split('/')[1]||'';
 const [page,setPage]=useState(0),[retry,setRetry]=useState(0),[result,setResult]=useState({state:'loading',rows:[]});
 useEffect(()=>{
  if(!ready)return;let active=true;setResult({state:'loading',rows:[]});
  window.nargisRatingFeedback(id,page*24).then(data=>{if(active)setResult(data)}).catch(()=>{if(active)setResult({state:'error',rows:[]})});
  return()=>{active=false};
 },[id,page,retry,ready]);
 return <main className="rating-feedback-page">
  <a className="form-back" href={role==='control'?'#admin-center':'#manage/'+encodeURIComponent(id)}>‹ رجوع</a>
  <header className="rating-feedback-heading"><h1>{role==='control'?'تقييمات الأنشطة':'تقييمات نشاطك'}</h1><p>ملاحظات خاصة لتحسين الخدمة. لا تظهر أسباب التقييم للجمهور.</p></header>
  {result.state==='loading'&&<p role="status">جاري تحميل التقييمات…</p>}
  {result.state==='signed-out'&&<section className="panel"><p>سجّل الدخول للوصول إلى التقييمات.</p><a className="btn" href="#account">تسجيل الدخول</a></section>}
  {result.state==='error'&&<section className="panel"><p>تعذر تحميل التقييمات أو لا تملك الصلاحية.</p><button className="btn secondary" type="button" onClick={()=>setRetry(v=>v+1)}>إعادة المحاولة</button></section>}
  {result.state==='ready'&&!result.rows.length&&<section className="panel">لا توجد تقييمات بعد.</section>}
  {result.state==='ready'&&result.rows.slice(0,24).map((row,i)=><article className="rating-feedback-card" key={row.business_id+'-'+row.updated_at+'-'+i}>{role==='control'&&<h2>{row.business_name}</h2>}<RatingStars rating={{average:row.stars,count:1}}/><p>{row.reason}</p><small>{new Date(row.updated_at).toLocaleDateString('ar-EG')}</small></article>)}
  {result.state==='ready'&&(page>0||result.rows.length>24)&&<div className="directory-pagination">{page>0&&<button className="btn secondary" onClick={()=>setPage(p=>p-1)}>السابق</button>}{result.rows.length>24&&<button className="btn" onClick={()=>setPage(p=>p+1)}>التالي</button>}</div>}
 </main>;
}
