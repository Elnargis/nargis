import React,{useEffect,useState} from 'react';
import {RatingStars} from './ratings.jsx';

function Metric({label,value}){return <article className="quality-metric"><small>{label}</small><strong>{value??'—'}</strong></article>}
function reviewDate(value){if(!value)return '—';const date=new Date(value);return Number.isFinite(date.getTime())?date.toLocaleDateString('ar-EG'):'—'}
export function RatingFeedback({role,ready,routeHash}){
 const id=decodeURIComponent(routeHash.split('/')[1]||'')||null;
 const [page,setPage]=useState(0),[retry,setRetry]=useState(0),[result,setResult]=useState({state:'loading',rows:[]});
 const [metrics,setMetrics]=useState({state:'loading',rows:[]}),[drafts,setDrafts]=useState({}),[busy,setBusy]=useState(''),[notice,setNotice]=useState(''),[signIn,setSignIn]=useState(false);
 const load=()=>setRetry(v=>v+1);
 useEffect(()=>{setPage(0);setDrafts({});setNotice('');setSignIn(false)},[id]);
 useEffect(()=>{
  if(!ready)return;
  const controller=new AbortController();setResult({state:'loading',rows:[]});
  window.nargisRatingFeedback(id,page*25,{signal:controller.signal}).then(data=>{if(!controller.signal.aborted)setResult(data)}).catch(error=>{if(!controller.signal.aborted&&error?.name!=='AbortError'&&error?.code!=='NARGIS_ABORTED')setResult({state:'error',rows:[]})});
  return()=>controller.abort();
 },[id,page,retry,ready]);
 useEffect(()=>{
  if(!ready)return;
  const controller=new AbortController();setMetrics({state:'loading',rows:[]});
  window.nargisRatingQualityMetrics(id,{signal:controller.signal}).then(data=>{if(!controller.signal.aborted)setMetrics(data)}).catch(error=>{if(!controller.signal.aborted&&error?.name!=='AbortError'&&error?.code!=='NARGIS_ABORTED')setMetrics({state:'error',rows:[]})});
  return()=>controller.abort();
 },[id,retry,ready]);
 const act=async(key,fn)=>{
  if(busy)return;setBusy(key);setNotice('');setSignIn(false);
  try{
   const response=await fn();
   if(response==='signed-out'){setSignIn(true);setNotice('انتهت جلسة الدخول أو لم تعد مسجلًا. سجّل الدخول ثم أعد المحاولة.');return}
   if(response!=='saved')throw Error('لم نتلقَّ تأكيدًا بحفظ الإجراء. لم نعرضه كإجراء ناجح. حاول مرة أخرى.');
   setNotice(key.startsWith('reply-')?'تم حفظ ردك بنجاح.':'تم حفظ قرار المراجعة بنجاح.');
   if(key.startsWith('reply-'))setDrafts(value=>({...value,[key.slice(6)]:''}));
   setRetry(value=>value+1);
  }catch(error){setNotice(error?.message||'تعذر تنفيذ الإجراء. حاول مرة أخرى.')}
  finally{setBusy('')}
 };
 const metricRows=metrics.rows||[];
 const totals=metricRows.reduce((a,r)=>({reviews:a.reviews+Number(r.total_reviews||0),low:a.low+Number(r.low_reviews||0),pending:a.pending+Number(r.pending_comments||0),approved:a.approved+Number(r.approved_comments||0)}),{reviews:0,low:0,pending:0,approved:0});
 return <main className="rating-feedback-page">
  <a className="form-back" href={role==='control'?'#ratings-admin':'#manage/'+encodeURIComponent(id||'')}>‹ رجوع</a>
  <header className="rating-feedback-heading"><h1>{role==='control'?'متابعة جودة الأنشطة':'تحسين جودة نشاطك'}</h1><p>{role==='control'?'راجع التقييمات والتعليقات قبل إظهارها للجمهور.':'كل تقييم فرصة لتحسين الخدمة. التقييمات خاصة بك وبإدارة النرجس.'}</p></header>
  {metrics.state==='loading'&&<p className="quality-note" role="status">جاري تحميل مؤشرات الجودة…</p>}
  {metrics.state==='signed-out'&&<section className="panel"><p>سجّل الدخول لعرض مؤشرات الجودة.</p><a className="btn" href="#account">تسجيل الدخول</a></section>}
  {metrics.state==='error'&&<section className="panel"><p className="quality-note">تعذر تحميل مؤشرات الجودة أو لا تملك الصلاحية.</p><button className="btn secondary" type="button" onClick={load}>إعادة المحاولة</button></section>}
  {metrics.state==='ready'&&<section className="quality-dashboard" aria-label="مؤشرات الجودة">
   <Metric label="إجمالي التقييمات" value={role==='control'&&!id?totals.reviews:metricRows[0]?.total_reviews??0}/>
   <Metric label="متوسط النجوم" value={role==='control'&&!id?(metricRows.length?(metricRows.reduce((n,r)=>n+Number(r.average_stars||0)*Number(r.total_reviews||0),0)/(totals.reviews||1)).toFixed(1):'—'):(metricRows[0]?.average_stars??'—')}/>
   <Metric label="تقييمات منخفضة (1–2)" value={role==='control'&&!id?totals.low:metricRows[0]?.low_reviews??0}/>
   <Metric label="تعليقات بانتظار المراجعة" value={role==='control'&&!id?totals.pending:metricRows[0]?.pending_comments??0}/>
   {role==='control'&&!id&&<Metric label="تعليقات منشورة" value={totals.approved}/>}
  </section>}
  {metrics.state==='ready'&&!metricRows.length&&<section className="panel">{role==='control'&&!id?'لا توجد مؤشرات تقييمات متاحة حاليًا.':'لا توجد تقييمات مسجلة لهذا النشاط حتى الآن.'}</section>}
  {role==='control'&&!id&&metrics.state==='ready'&&!!metricRows.length&&<section className="quality-business-list"><h2>مؤشرات الأنشطة</h2>{metricRows.map(r=><a key={r.business_id} href={'#ratings-admin/'+r.business_id}><b>{r.business_name}</b><span>{r.total_reviews} تقييم · {r.average_stars??'—'} ★ · {r.low_reviews} منخفض</span></a>)}</section>}
  <h2 className="quality-section-title">{role==='control'?'مراجعة التعليقات والتقييمات':'تقييمات العملاء وردودك'}</h2>
  {result.state==='loading'&&<p role="status">جاري تحميل التقييمات…</p>}
  {result.state==='signed-out'&&<section className="panel"><p>سجّل الدخول للوصول إلى التقييمات.</p><a className="btn" href="#account">تسجيل الدخول</a></section>}
  {result.state==='error'&&<section className="panel"><p>تعذر تحميل التقييمات أو لا تملك الصلاحية.</p><button className="btn secondary" type="button" onClick={load}>إعادة المحاولة</button></section>}
  {result.state==='ready'&&!result.rows.length&&<section className="panel">{page>0?'لا توجد تقييمات إضافية في هذه الصفحة.':'لا توجد تقييمات بعد.'}</section>}
  {result.state==='ready'&&result.rows.map((row,i)=><article className="rating-feedback-card" key={row.business_id+'-'+row.reviewer_id+'-'+i}>
   {role==='control'&&<h2>{row.business_name}</h2>}
   <div className="quality-review-top"><RatingStars rating={{average:row.stars,count:1}}/><small>{reviewDate(row.updated_at)}</small></div>
   <p className="quality-review-reason">{row.reason||'تقييم بالنجوم دون تعليق مكتوب.'}</p>
   {role==='control'&&<p className="quality-status">حالة التعليق: {row.public_status==='approved'?'معتمد للنشر':row.public_status==='rejected'?'مرفوض':row.reason?'بانتظار المراجعة':'لا يوجد تعليق عام'}</p>}
   {row.owner_reply&&<div className="quality-owner-reply"><b>رد صاحب النشاط</b><p>{row.owner_reply}</p></div>}
   {role==='business'&&!row.owner_reply&&<form className="quality-reply-form" aria-busy={busy==='reply-'+row.reviewer_id} onSubmit={e=>{e.preventDefault();act('reply-'+row.reviewer_id,()=>window.nargisReplyRating(row.business_id,row.reviewer_id,drafts[row.reviewer_id]||''))}}>
    <label>ردك على العميل<textarea maxLength={500} minLength={2} value={drafts[row.reviewer_id]||''} onChange={e=>setDrafts(v=>({...v,[row.reviewer_id]:e.target.value}))} placeholder="اشكره ووضح له كيف هتتعامل مع ملاحظته." required/></label>
    <button type="submit" className="btn" disabled={!!busy||(drafts[row.reviewer_id]||'').trim().length<2} aria-busy={busy==='reply-'+row.reviewer_id}>{busy==='reply-'+row.reviewer_id?'جاري الحفظ…':'إرسال الرد'}</button>
   </form>}
   {role==='control'&&row.reason&&row.public_status!=='approved'&&row.public_status!=='rejected'&&<div className="quality-moderation-actions">
    <button type="button" className="btn" disabled={!!busy} aria-busy={busy==='approve-'+row.reviewer_id} onClick={()=>act('approve-'+row.reviewer_id,()=>window.nargisModerateRating(row.business_id,row.reviewer_id,'approved'))}>{busy==='approve-'+row.reviewer_id?'جاري الاعتماد…':'اعتماد التعليق للنشر'}</button>
    <button type="button" className="btn secondary" disabled={!!busy} aria-busy={busy==='reject-'+row.reviewer_id} onClick={()=>act('reject-'+row.reviewer_id,()=>window.nargisModerateRating(row.business_id,row.reviewer_id,'rejected'))}>{busy==='reject-'+row.reviewer_id?'جاري الرفض…':'رفض النشر'}</button>
   </div>}
  </article>)}
  {notice&&<p className="quality-note" role="status" aria-live="polite">{notice}{signIn&&<a href="#account"> تسجيل الدخول</a>}</p>}
  {result.state==='ready'&&(page>0||result.rows.length===25)&&<div className="directory-pagination">{page>0&&<button className="btn secondary" onClick={()=>setPage(p=>p-1)}>السابق</button>}{result.rows.length===25&&<button className="btn" onClick={()=>setPage(p=>p+1)}>التالي</button>}</div>}
 </main>;
}
