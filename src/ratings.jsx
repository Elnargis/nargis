import React,{useEffect,useRef,useState} from 'react';
export function useRatingSummaries(rows,enabled,revision=0){
 const ids=[...new Set((rows||[]).filter(r=>!r.demo).map(r=>r.id))].sort().join(',');
 const [result,setResult]=useState({key:'',values:{},error:false,loading:false});
 const [reload,setReload]=useState(0);
 useEffect(()=>{const invalidate=()=>setReload(value=>value+1);window.addEventListener('nargis-rating-summaries-invalidated',invalidate);return()=>window.removeEventListener('nargis-rating-summaries-invalidated',invalidate)},[]);
 useEffect(()=>{
  if(!enabled||!ids)return;
  if(typeof window.nargisRatingSummaries!=='function'){setResult({key:ids,values:{},error:true,loading:false});return;}
  const controller=new AbortController();
  setResult(old=>({key:ids,values:old.key===ids?old.values:{},error:false,loading:true}));
  window.nargisRatingSummaries(ids.split(','),{signal:controller.signal}).then(values=>{if(!controller.signal.aborted)setResult({key:ids,values:values&&typeof values==='object'&&!Array.isArray(values)?values:{},error:false,loading:false});}).catch(error=>{if(!controller.signal.aborted&&error?.name!=='AbortError'&&error?.code!=='NARGIS_ABORTED')setResult(old=>({key:ids,values:old.values||{},error:true,loading:false}));});
  return()=>controller.abort();
 },[enabled,ids,revision,reload]);
 return {values:enabled&&result.key===ids?result.values:{},loading:enabled&&!!ids&&(result.key!==ids||result.loading),error:enabled&&result.key===ids&&result.error,retry:()=>setReload(value=>value+1)};
}
export function RatingStars({rating,reserve=false,state='ready'}){
 if(!rating){if(!reserve)return null;const label=state==='loading'?'جاري التحميل':state==='error'?'غير متاح':'جديد';const description=state==='loading'?'جاري تحميل التقييمات':state==='error'?'تعذر تحميل التقييمات':'لا توجد تقييمات بعد';return <span className={'rating-summary rating-summary-placeholder rating-summary-placeholder-'+state} aria-label={description}>{state==='ready'&&<span className="rating-stars" aria-hidden="true">★★★★★</span>}<b>{label}</b></span>;}
 const count=Number(rating.count)||0,average=Math.max(0,Math.min(5,Number(rating.average)||0));
 return <span className="rating-summary" aria-label={count?average+' من 5، '+count+' تقييم':'لا توجد تقييمات بعد'}><span className="rating-stars" aria-hidden="true">{[1,2,3,4,5].map(n=><span key={n} className={n<=Math.round(average)?'filled':''}>★</span>)}</span><b>{count?average.toFixed(1):'جديد'}</b>{count>0&&<small>({count} تقييم)</small>}</span>;
}
const publicRatingCommentsCache=new Map(),publicRatingCommentsBusinessEpoch=new Map();
let publicRatingCommentsCacheEpoch=0;
function bumpPublicRatingCommentsBusinessEpoch(id){publicRatingCommentsBusinessEpoch.set(id,(publicRatingCommentsBusinessEpoch.get(id)||0)+1);}
function invalidateAllPublicRatingComments(){
 publicRatingCommentsCacheEpoch++;publicRatingCommentsCache.clear();
 if(typeof window!=='undefined'&&typeof window.dispatchEvent==='function'&&typeof Event==='function')window.dispatchEvent(new Event('nargis-public-rating-comments-invalidated'));
}
if(typeof window!=='undefined'){
 window.addEventListener('nargis-auth-changed',invalidateAllPublicRatingComments);
 window.addEventListener('nargis-data-cache-invalidated',event=>{
  const endpoint=String(event?.detail?.endpoint||'').split('?')[0];
  if(!endpoint||['/rest/v1/businesses','/rest/v1/rpc/merchant_soft_delete_business','/rest/v1/rpc/merchant_restore_business','/rest/v1/rpc/set_business_control_v1'].includes(endpoint))invalidateAllPublicRatingComments();
 });
}
function PublicRatingComments({businessId}){
 const sentinel=useRef(null),[nearBusinessId,setNearBusinessId]=useState(''),[rows,setRows]=useState([]),[state,setState]=useState('idle'),[retry,setRetry]=useState(0);
 useEffect(()=>{
  const invalidate=event=>{
   if(event?.detail?.businessId&&event.detail.businessId!==businessId)return;
   bumpPublicRatingCommentsBusinessEpoch(businessId);publicRatingCommentsCache.delete(businessId);
   if(nearBusinessId===businessId||state==='ready'||state==='loading'){setNearBusinessId(businessId);setRows([]);setState('loading');setRetry(value=>value+1);}
  };
  window.addEventListener('nargis-public-rating-comments-invalidated',invalidate);
  return()=>window.removeEventListener('nargis-public-rating-comments-invalidated',invalidate);
 },[businessId,nearBusinessId,state]);
 useEffect(()=>{
  setNearBusinessId('');
  const cached=publicRatingCommentsCache.get(businessId);
  if(cached&&Date.now()-cached.at<60000){setRows(cached.rows);setState('ready');return;}
  setRows([]);setState('idle');
  const target=sentinel.current;if(!target)return;
  if(!('IntersectionObserver' in window)){setNearBusinessId(businessId);return;}
  const observer=new IntersectionObserver(entries=>{if(entries.some(entry=>entry.isIntersecting)){setNearBusinessId(businessId);observer.disconnect();}},{rootMargin:'160px'});
  observer.observe(target);return()=>observer.disconnect();
 },[businessId]);
 useEffect(()=>{
  if(nearBusinessId!==businessId)return;
  const controller=new AbortController(),globalEpoch=publicRatingCommentsCacheEpoch,businessEpoch=publicRatingCommentsBusinessEpoch.get(businessId)||0;setState('loading');
  if(typeof window.nargisPublicRatingComments!=='function'){setState('error');return()=>controller.abort();}
  window.nargisPublicRatingComments(businessId,{signal:controller.signal}).then(data=>{
   const value=Array.isArray(data)?data:[];
   if(controller.signal.aborted||globalEpoch!==publicRatingCommentsCacheEpoch||businessEpoch!==(publicRatingCommentsBusinessEpoch.get(businessId)||0))return;
   publicRatingCommentsCache.set(businessId,{at:Date.now(),rows:value});
   while(publicRatingCommentsCache.size>20)publicRatingCommentsCache.delete(publicRatingCommentsCache.keys().next().value);
   setRows(value);setState('ready');
  }).catch(error=>{if(!controller.signal.aborted&&error?.name!=='AbortError'&&error?.code!=='NARGIS_ABORTED')setState('error');});
  return()=>controller.abort();
 },[businessId,nearBusinessId,retry]);
 const sentinelNode=<div ref={sentinel} className="public-rating-comments-sentinel" aria-hidden="true"/>;
 if(state==='idle')return sentinelNode;
 if(state==='loading')return <>{sentinelNode}<p className="public-rating-status" role="status">جاري تحميل التعليقات المعتمدة…</p></>;
 if(state==='error')return <>{sentinelNode}<p className="public-rating-status" role="status">تعذر تحميل التعليقات حاليًا. <button type="button" onClick={()=>setRetry(value=>value+1)}>إعادة المحاولة</button></p></>;
 if(!rows.length)return sentinelNode;
 return <>{sentinelNode}<section className="public-rating-comments"><h3>آراء العملاء المعتمدة</h3>{rows.map((r,i)=><article key={r.updated_at+'-'+i}><RatingStars rating={{average:r.stars,count:1}}/><p>{r.comment}</p>{r.owner_reply&&<div className="public-owner-reply"><b>رد صاحب النشاط</b><p>{r.owner_reply}</p></div>}</article>)}</section></>;
}
export function RatingPanel({business,ready}){
 const [stars,setStars]=useState(0),[reason,setReason]=useState(''),[open,setOpen]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[signIn,setSignIn]=useState(false);
 const ratingFeed=useRatingSummaries([business],ready),summary=ratingFeed.values[business.id];
 const submit=async e=>{
  e.preventDefault();const commentLength=reason.trim().length;if(busy||!stars||commentLength>500||(commentLength>0&&commentLength<3)){setMessage('التعليق اختياري، ولو هتكتب تعليق اكتب من 3 إلى 500 حرف.');return;}
  setBusy(true);setMessage('');setSignIn(false);
  try{
   const result=await window.nargisSubmitRating(business.id,stars,reason.trim());
   if(result==='signed-out'){setSignIn(true);setMessage('سجّل الدخول لتتمكن من إرسال تقييمك.');return}
   if(result!=='saved')throw Error('لم نتلقَّ تأكيدًا بحفظ التقييم. حاول مرة أخرى.');
   setReason('');setStars(0);setOpen(false);setMessage('تم حفظ تقييمك بنجاح. يمكنك إرسال تقييم واحد لكل نشاط، والتعليق لا يظهر للجمهور إلا بعد مراجعته واعتماده.');window.nargisSuccessV51?.('تم حفظ تقييمك');
  }catch(error){setMessage(error?.message||'تعذر حفظ التقييم. تأكد من توثيق حسابك وأن النشاط متاح للتقييم، ثم حاول مرة أخرى.') }
  finally{setBusy(false)}
 };
 return <section className="store-rating-panel">
  <div className="store-rating-heading"><div><h2>تقييم النشاط</h2>{summary?<RatingStars rating={summary}/>:ratingFeed.error?<small role="status">تعذر تحميل التقييمات. <button type="button" onClick={ratingFeed.retry}>إعادة المحاولة</button></small>:ratingFeed.loading?<small role="status">جاري تحميل التقييمات…</small>:<small role="status">{ready?'لا توجد تقييمات بعد.':'تحميل بيانات النشاط…'}</small>}</div><button className="rating-action" type="button" onClick={()=>{setOpen(v=>!v);setMessage('')}} aria-expanded={open} disabled={busy}>قيّم تجربتك</button></div>
  {open&&<form className="rating-form" onSubmit={submit} aria-busy={busy}>
   <p>تقييمك بيساعد صاحب النشاط وإدارة النرجس على تحسين الخدمة.</p>
   <fieldset disabled={busy}><legend>اختار عدد النجوم</legend><div className="rating-picker" role="radiogroup" aria-label="عدد النجوم">{[1,2,3,4,5].map(n=><label key={n} className={n<=stars?'selected':''}><input type="radio" name="stars" value={n} checked={stars===n} onChange={()=>setStars(n)} required aria-label={n+' من 5'}/><span aria-hidden="true">★</span></label>)}</div></fieldset>
   <label className="field">احكيلنا عن تجربتك<textarea maxLength={500} value={reason} disabled={busy} onChange={e=>setReason(e.target.value)} placeholder="التعليق اختياري، 3 أحرف على الأقل إذا كتبت تعليقًا…"/></label>
   <p className="rating-privacy">🔒 صاحب النشاط وإدارة النرجس يقدروا يشوفوا تقييمك وتعليقك. التعليقات لا تظهر للجمهور إلا بعد مراجعة الإدارة واعتمادها. التقييم مرتبط بحساب موثّق، ويمكنك إرسال تقييم واحد لكل نشاط.</p>
   <button className="btn" disabled={busy||!stars||(reason.trim().length>0&&reason.trim().length<3)} aria-busy={busy}>{busy?'جاري الإرسال…':'إرسال التقييم'}</button>
  </form>}
  {message&&<p className="rating-message" role="status" aria-live="polite">{message}{signIn&&<a href="#account"> تسجيل الدخول</a>}</p>}
  <PublicRatingComments businessId={business.id}/>
 </section>;
}
