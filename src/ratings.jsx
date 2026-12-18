import React,{useEffect,useRef,useState} from 'react';

export function useRatingSummaries(rows,enabled,revision=0){
 const ids=[...new Set((rows||[]).filter(r=>!r.demo).map(r=>r.id))].sort().join(',');
 const [result,setResult]=useState({key:'',values:{},error:false,loading:false});
 const [reload,setReload]=useState(0);
 useEffect(()=>{
  if(!enabled||!ids||typeof window.nargisRatingSummaries!=='function')return;
  const controller=new AbortController();
  setResult(old=>({key:ids,values:old.values||{},error:false,loading:true}));
  window.nargisRatingSummaries(ids.split(','),{signal:controller.signal}).then(values=>{if(!controller.signal.aborted)setResult({key:ids,values,error:false,loading:false});}).catch(error=>{if(!controller.signal.aborted&&error?.name!=='AbortError'&&error?.code!=='NARGIS_ABORTED')setResult(old=>({key:ids,values:old.values||{},error:true,loading:false}));});
  return()=>controller.abort();
 },[enabled,ids,revision,reload]);
 return {values:enabled?result.values:{},loading:enabled&&result.key===ids&&result.loading,error:enabled&&result.key===ids&&result.error,retry:()=>setReload(value=>value+1)};
}
export function RatingStars({rating,reserve=false}){
 if(!rating)return reserve?<span className="rating-summary rating-summary-placeholder" aria-hidden="true"><span className="rating-stars">★★★★★</span><b>0.0</b></span>:null;
 const count=Number(rating.count)||0,average=Math.max(0,Math.min(5,Number(rating.average)||0));
 return <span className="rating-summary" aria-label={count?average+' من 5، '+count+' تقييم':'لا توجد تقييمات بعد'}><span className="rating-stars" aria-hidden="true">{[1,2,3,4,5].map(n=><span key={n} className={n<=Math.round(average)?'filled':''}>★</span>)}</span><b>{count?average.toFixed(1):'جديد'}</b>{count>0&&<small>({count})</small>}</span>;
}

const publicRatingCommentsCache=new Map();
let publicRatingCommentsCacheEpoch=0;
if(typeof window!=='undefined'){
 const clearPublicRatingCommentsCache=()=>{publicRatingCommentsCacheEpoch++;publicRatingCommentsCache.clear();};
 window.addEventListener('nargis-auth-changed',clearPublicRatingCommentsCache);
 window.addEventListener('nargis-data-cache-invalidated',clearPublicRatingCommentsCache);
}
function PublicRatingComments({businessId}){
 const sentinel=useRef(null),[nearBusinessId,setNearBusinessId]=useState(''),[rows,setRows]=useState([]),[state,setState]=useState('idle'),[retry,setRetry]=useState(0),[cacheRevision,setCacheRevision]=useState(0);
 useEffect(()=>{const invalidate=()=>setCacheRevision(value=>value+1);window.addEventListener('nargis-auth-changed',invalidate);window.addEventListener('nargis-data-cache-invalidated',invalidate);return()=>{window.removeEventListener('nargis-auth-changed',invalidate);window.removeEventListener('nargis-data-cache-invalidated',invalidate)};},[]);
 useEffect(()=>{
  setNearBusinessId('');
  const cached=publicRatingCommentsCache.get(businessId);
  if(cached&&Date.now()-cached.at<60000){setRows(cached.rows);setState('ready');return;}
  setRows([]);setState('idle');
  const target=sentinel.current;if(!target)return;
  if(!('IntersectionObserver' in window)){setNearBusinessId(businessId);return;}
  const observer=new IntersectionObserver(entries=>{if(entries.some(entry=>entry.isIntersecting)){setNearBusinessId(businessId);observer.disconnect();}},{rootMargin:'160px'});
  observer.observe(target);return()=>observer.disconnect();
 },[businessId,cacheRevision]);
 useEffect(()=>{
  if(nearBusinessId!==businessId)return;
  const controller=new AbortController(),cacheEpoch=publicRatingCommentsCacheEpoch;setState('loading');
  if(typeof window.nargisPublicRatingComments!=='function'){setState('error');return()=>controller.abort();}
  window.nargisPublicRatingComments(businessId,{signal:controller.signal}).then(data=>{
   const value=Array.isArray(data)?data:[];
   if(controller.signal.aborted)return;
   if(cacheEpoch!==publicRatingCommentsCacheEpoch){setRetry(value=>value+1);return;}
   publicRatingCommentsCache.set(businessId,{at:Date.now(),rows:value});
   while(publicRatingCommentsCache.size>20)publicRatingCommentsCache.delete(publicRatingCommentsCache.keys().next().value);
   setRows(value);setState('ready');
  }).catch(error=>{if(!controller.signal.aborted&&error?.name!=='AbortError'&&error?.code!=='NARGIS_ABORTED')setState('error');});
  return()=>controller.abort();
 },[businessId,nearBusinessId,retry]);
 const sentinelNode=<div ref={sentinel} className="public-rating-comments-sentinel" aria-hidden="true"/>;
 if(state==='idle')return sentinelNode;
 if(state==='loading')return <>{sentinelNode}<p className="public-rating-status">جاري تحميل التعليقات المعتمدة…</p></>;
 if(state==='error')return <>{sentinelNode}<p className="public-rating-status" role="status">تعذر تحميل التعليقات حاليًا. <button type="button" onClick={()=>setRetry(value=>value+1)}>إعادة المحاولة</button></p></>;
 if(!rows.length)return sentinelNode;
 return <>{sentinelNode}<section className="public-rating-comments"><h3>آراء العملاء المعتمدة</h3>{rows.map((r,i)=><article key={r.updated_at+'-'+i}><RatingStars rating={{average:r.stars,count:1}}/><p>{r.comment}</p>{r.owner_reply&&<div className="public-owner-reply"><b>رد صاحب النشاط</b><p>{r.owner_reply}</p></div>}</article>)}</section></>;
}

export function RatingPanel({business,ready}){
 const [stars,setStars]=useState(0),[reason,setReason]=useState(''),[open,setOpen]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[revision,setRevision]=useState(0),[signIn,setSignIn]=useState(false);
 const ratingFeed=useRatingSummaries([business],ready,revision),summary=ratingFeed.values[business.id];
 const submit=async e=>{
  e.preventDefault();if(busy||!stars)return;
  setBusy(true);setMessage('');setSignIn(false);
  try{
   const result=await window.nargisSubmitRating(business.id,stars,reason.trim());
   if(result==='signed-out'){setSignIn(true);setMessage('سجّل الدخول لتتمكن من إرسال تقييمك.');return}
   setReason('');setStars(0);setOpen(false);setRevision(n=>n+1);setMessage('تم إرسال تقييمك. التقييم لا يمكن تعديله، والتعليق لا يظهر للجمهور إلا بعد مراجعته.');window.nargisSuccessV51?.('تم إرسال تقييمك');
  }catch{setMessage('تعذر إرسال التقييم. ربما سبق لك تقييم هذا النشاط، أو أن النشاط غير مؤهل للتقييم.') }
  finally{setBusy(false)}
 };
 return <section className="store-rating-panel">
  <div className="store-rating-heading"><div><h2>تقييم النشاط</h2>{summary?<RatingStars rating={summary}/>:ratingFeed.error?<small role="status">تعذر تحميل التقييمات. <button type="button" onClick={ratingFeed.retry}>إعادة المحاولة</button></small>:<small role="status">{ready?'جاري تحميل التقييمات…':'تحميل بيانات النشاط…'}</small>}</div><button className="rating-action" type="button" onClick={()=>{setOpen(v=>!v);setMessage('')}} aria-expanded={open}>قيّم تجربتك</button></div>
  {open&&<form className="rating-form" onSubmit={submit}>
   <p>تقييمك بيساعد صاحب النشاط وإدارة النرجس على تحسين الخدمة.</p>
   <fieldset disabled={busy}><legend>اختار عدد النجوم</legend><div className="rating-picker" role="radiogroup" aria-label="عدد النجوم">{[1,2,3,4,5].map(n=><label key={n} className={n<=stars?'selected':''}><input type="radio" name="stars" value={n} checked={stars===n} onChange={()=>setStars(n)} required aria-label={n+' من 5'}/><span aria-hidden="true">★</span></label>)}</div></fieldset>
   <label className="field">احكيلنا عن تجربتك (اختياري)<textarea maxLength={500} value={reason} disabled={busy} onChange={e=>setReason(e.target.value)} placeholder="إيه اللي عجبك؟ وإيه اللي محتاج يتحسن؟"/></label>
   <p className="rating-privacy">🔒 صاحب النشاط وإدارة النرجس يقدروا يشوفوا تقييمك وتعليقك. التعليقات لا تظهر للجمهور إلا بعد مراجعة الإدارة واعتمادها. التقييم مرتبط بحساب موثّق، ومتاح مرة واحدة لكل نشاط.</p>
   <button className="btn" disabled={busy||!stars}>{busy?'جاري الإرسال…':'إرسال التقييم'}</button>
  </form>}
  {message&&<p className="rating-message" role="status">{message}{signIn&&<a href="#account"> تسجيل الدخول</a>}</p>}
  <PublicRatingComments businessId={business.id}/>
 </section>;
}
