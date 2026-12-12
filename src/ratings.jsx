import React,{useEffect,useState} from 'react';

export function useRatingSummaries(rows,enabled,revision=0){
 const ids=[...new Set((rows||[]).filter(r=>!r.demo).map(r=>r.id))].sort().join(',');
 const [result,setResult]=useState({key:'',values:{},error:false});
 const [reload,setReload]=useState(0);
 useEffect(()=>{
  window.__nargisRatingDiagnostics={enabled,ids,available:typeof window.nargisRatingSummaries==='function',fetchStarted:false};
  console.debug?.('[NARGIS_RATING_HOOK] '+JSON.stringify({enabled,ids,available:typeof window.nargisRatingSummaries==='function'}));
  if(!enabled||!ids||typeof window.nargisRatingSummaries!=='function')return;
  window.__nargisRatingDiagnostics.fetchStarted=true;
  console.debug?.('[NARGIS_RATING_FETCH_START] '+JSON.stringify({count:ids.split(',').length}));
  let active=true;setResult({key:ids,values:{},error:false});
  window.nargisRatingSummaries(ids.split(',')).then(values=>{if(active)setResult({key:ids,values,error:false});}).catch(()=>{if(active)setResult({key:ids,values:{},error:true});});
  return()=>{active=false};
 },[enabled,ids,revision,reload]);
 return {values:enabled&&result.key===ids?result.values:{},error:enabled&&result.key===ids&&result.error,retry:()=>setReload(value=>value+1)};
}
export function RatingStars({rating,reserve=false}){
 if(!rating)return reserve?<span className="rating-summary rating-summary-placeholder" aria-hidden="true"><span className="rating-stars">★★★★★</span><b>0.0</b></span>:null;
 const count=Number(rating.count)||0,average=Math.max(0,Math.min(5,Number(rating.average)||0));
 return <span className="rating-summary" aria-label={count?average+' من 5، '+count+' تقييم':'لا توجد تقييمات بعد'}><span className="rating-stars" aria-hidden="true">{[1,2,3,4,5].map(n=><span key={n} className={n<=Math.round(average)?'filled':''}>★</span>)}</span><b>{count?average.toFixed(1):'جديد'}</b>{count>0&&<small>({count})</small>}</span>;
}

function PublicRatingComments({businessId}){
 const [rows,setRows]=useState([]),[state,setState]=useState('loading');
 useEffect(()=>{let active=true;window.nargisPublicRatingComments(businessId).then(data=>{if(active){setRows(data);setState('ready')}}).catch(()=>{if(active)setState('error')});return()=>{active=false}},[businessId]);
 if(state==='loading')return <p className="public-rating-status">جاري تحميل التعليقات المعتمدة…</p>;
 if(state==='error')return <p className="public-rating-status">تعذر تحميل التعليقات حاليًا.</p>;
 if(!rows.length)return null;
 return <section className="public-rating-comments"><h3>آراء العملاء المعتمدة</h3>{rows.map((r,i)=><article key={r.updated_at+'-'+i}><RatingStars rating={{average:r.stars,count:1}}/><p>{r.comment}</p>{r.owner_reply&&<div className="public-owner-reply"><b>رد صاحب النشاط</b><p>{r.owner_reply}</p></div>}</article>)}</section>;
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
  <div className="store-rating-heading"><div><h2>تقييم النشاط</h2>{summary?<RatingStars rating={summary}/>:<small>التقييمات غير متاحة حاليًا</small>}{ratingFeed.error&&<small role="status">تعذر تحميل التقييمات. <button type="button" onClick={ratingFeed.retry}>إعادة المحاولة</button></small>}</div><button className="rating-action" type="button" onClick={()=>{setOpen(v=>!v);setMessage('')}} aria-expanded={open}>قيّم تجربتك</button></div>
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
