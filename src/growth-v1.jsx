import React,{useEffect,useState} from 'react';
import {PlacementPreview} from './ads-preview.jsx';
import {inferTopics} from './ads-engine-v1.js';
import {recommendPackage} from './growth-v2-logic.js';
import {status,goals,packageCopy,mediaTypes,fmt,day,useLoad,Gate,Frame} from './growth-common.jsx';
function RequestForm({data,onSaved}){
 const [step,setStep]=useState(1),[business,setBusiness]=useState(data.businesses[0]?.id||''),[goal,setGoal]=useState('awareness'),[packageId,setPackage]=useState(''),[title,setTitle]=useState(''),[notes,setNotes]=useState(''),[days,setDays]=useState(7),[budget,setBudget]=useState(''),[design,setDesign]=useState(false),[file,setFile]=useState(null),[src,setSrc]=useState(''),[query,setQuery]=useState(''),[msg,setMsg]=useState(''),[busy,setBusy]=useState(false),[trial,setTrial]=useState(false),[searchDemand,setSearchDemand]=useState(null),[demand,setDemand]=useState(null);
 const enabledPackages=data.packages.filter(x=>x.enabled),pkg=enabledPackages.find(x=>x.id===packageId),recommendation=recommendPackage(goal,enabledPackages,budget);
 useEffect(()=>{const controller=new AbortController();let live=true;setSearchDemand(null);if(business)window.nargisMerchantSearchInterest(business,{signal:controller.signal}).then(d=>{if(live)setSearchDemand(d)}).catch(error=>{if(live&&error?.code!=='NARGIS_ABORTED'&&error?.name!=='AbortError')setSearchDemand(null)});return()=>{live=false;controller.abort()}},[business]);
 useEffect(()=>{const controller=new AbortController();let live=true;setDemand(null);if(business)window.nargisMerchantDemand(business,{signal:controller.signal}).then(d=>{if(live)setDemand(d)}).catch(error=>{if(live&&error?.code!=='NARGIS_ABORTED'&&error?.name!=='AbortError')setDemand({error:true})});return()=>{live=false;controller.abort()}},[business]);
 useEffect(()=>{if(!file){setSrc('');return}const u=URL.createObjectURL(file);setSrc(u);return()=>URL.revokeObjectURL(u)},[file]);
 const relatedTopics=inferTopics([data.businesses.find(b=>b.id===business)?.name||'',...(searchDemand?.catalog_names||[])].join(' '));
 const relatedSearches=(searchDemand?.topics||[]).filter(x=>relatedTopics.includes(x.topic));
 function chooseFile(e){const f=e.target.files?.[0]||null;setMsg('');if(f&&((f.type.startsWith('image/')&&f.size>8*1024*1024)||(f.type==='video/mp4'&&f.size>1500000)||(!f.type.startsWith('image/')&&f.type!=='video/mp4'))){e.target.value='';setFile(null);setMsg('الصور حتى 8 ميجابايت (وتتحول تلقائيًا إلى WebP)، والفيديو MP4 حتى 1.5 ميجابايت.');return;}setFile(f)}
 function next(){setMsg('');if(step===1&&!business){setMsg('اختار النشاط اللي هتعلن عنه.');return;}if(step===2&&!pkg){setMsg(enabledPackages.length?'اختار باقة قبل المتابعة.':'خدمة الترويج غير متاحة حاليًا؛ لا توجد باقات مفعّلة.');return;}setStep(x=>Math.min(3,x+1));}
 async function submit(e){
  e.preventDefault();if(busy)return;setMsg('');
  if(!pkg||!business||title.trim().length<2||(!file&&!design)){setMsg('كمّل عنوان الإعلان وارفع صورة أو فيديو، أو اطلب مساعدة في التصميم.');return;}
  setBusy(true);
  try{
   let encoded=null,creativeType=file?.type||null;
   if(file?.type.startsWith('image/')){
    const prepared=await window.nargisPrepareListingPhotoV5(file),match=/^data:image\/webp;base64,([A-Za-z0-9+/]+={0,2})$/.exec(prepared||'');
    if(!match)throw Error('تعذر تجهيز الصورة بصيغة WebP. جرّب صورة أخرى.');
    encoded=match[1];creativeType='image/webp';
   }else if(file){
    if(file.type!=='video/mp4'||file.size>1500000)throw Error('الفيديو يجب أن يكون MP4 وأقل من 1.5 ميجابايت.');
    encoded=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).split(',')[1]);r.onerror=reject;r.readAsDataURL(file)});
   }
   await window.nargisGrowthRequest({business_id:business,package_id:pkg.id,goal,title:title.trim(),notes,preferred_days:Number(trial?data.trialPolicy.duration_days:days),trial_requested:trial,budget:trial||budget===''?null:Number(budget),needs_design:design,creative_type:creativeType,creative_b64:encoded});
   onSaved();
  }catch(error){setMsg(error?.message||'تعذر إرسال الطلب. راجع البيانات وحاول مرة تانية.')}finally{setBusy(false)}
 }
 return <form className="panel smart-campaign-editor merchant-ad-wizard" onSubmit={submit}>
  <div className="merchant-ad-wizard-head"><div><small>طلب إعلان جديد</small><h2>خلّي جيرانك يعرفوا نشاطك</h2></div><span>الخطوة {step} من 3</span></div>
  <div className="merchant-ad-wizard-progress" aria-label={'الخطوة '+step+' من 3'}><i data-active={step>=1}/><i data-active={step>=2}/><i data-active={step>=3}/></div>
  {step===1&&<section className="merchant-ad-step">
   <h3>1. اختار النشاط وهدف الإعلان</h3>
   <label className="field">النشاط<select aria-label="النشاط المعلن" required value={business} onChange={e=>setBusiness(e.target.value)}>{data.businesses.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
   <label className="field">عايز تحقق إيه من الإعلان؟<select value={goal} onChange={e=>setGoal(e.target.value)}>{goals.map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
   {demand&&!demand.error&&<section className="ad-placement"><h4>الطلب في منطقتك · آخر 30 يوم</h4><p>طلبات السكان المنشورة: {demand.area_requests}</p><p>طلبات مرتبطة بمنتجاتك المنشورة: {demand.matching_requests}</p><small>{demand.catalog_items?'أرقام فعلية من الطلبات المنشورة، وليست ضمانًا للمبيعات.':'أضف منتجاتك وخدماتك المعتمدة لتحسين قياس الطلب المرتبط.'}</small></section>}
   {searchDemand&&<section className="ad-placement"><h4>اهتمام البحث بنشاطك · آخر 30 يوم</h4>{relatedSearches.length?<p>جلسات بحث مرتبطة بتخصصاتك: {relatedSearches.reduce((sum,x)=>sum+Number(x.searches||0),0)}</p>:<p>لسه مفيش بيانات كافية عن تخصص نشاطك.</p>}<small>مؤشرات مجمعة حسب التخصص والمنطقة، دون تخزين كلمات البحث أو هوية الباحث.</small></section>}
   <button type="button" className="btn" onClick={next}>التالي: اختار الباقة</button>
  </section>}
  {step===2&&<section className="merchant-ad-step">
   <h3>2. اختار الباقة والمدة</h3>
   {recommendation&&<section className="ad-placement"><b>الباقة المقترحة: {recommendation.title}</b><small>{packageCopy[recommendation.id]} · {fmt(recommendation.price)}</small><button type="button" className="btn secondary" onClick={()=>{setPackage(recommendation.id);setDays(recommendation.duration_days)}}>اختيار الباقة المقترحة</button></section>}
   {enabledPackages.length?<div className="studio-slot-options">{enabledPackages.map(p=><label key={p.id} className={p.id===packageId?'chosen':''}><input type="radio" name="package" value={p.id} checked={p.id===packageId} onChange={()=>{setPackage(p.id);setDays(p.duration_days)}}/><span><b>{p.title} · {fmt(p.price)}</b><small>{packageCopy[p.id]} · {p.duration_days} أيام مبدئيًا</small></span></label>)}</div>:<section className="role-home-message"><b>الترويج غير متاح حاليًا</b><p>لا توجد باقات إعلانية مفعّلة من الإدارة حتى الآن.</p></section>}
   {data.trialPolicy?.enabled&&<label className="ad-enable"><span><b>طلب تجربة إعلانية مجانية</b><small>لمدة {data.trialPolicy.duration_days} أيام، وفق الأهلية والسعة ومراجعة الإدارة.</small></span><input type="checkbox" checked={trial} onChange={e=>setTrial(e.target.checked)}/></label>}
   <div className="studio-two-fields"><label className="field">مدة الإعلان بالأيام<input required type="number" min="1" max="90" value={trial?data.trialPolicy.duration_days:days} disabled={trial} onChange={e=>setDays(e.target.value)}/></label><label className="field">ميزانيتك (اختياري)<input type="number" min=".01" step=".01" max="9999999999.99" value={trial?'':budget} disabled={trial} onChange={e=>setBudget(e.target.value)}/></label></div>
   <div className="merchant-ad-step-actions"><button type="button" className="btn secondary" onClick={()=>{setMsg('');setStep(1)}}>رجوع</button><button type="button" className="btn" disabled={!pkg} onClick={next}>التالي: جهّز الإعلان</button></div>
  </section>}
  {step===3&&<section className="merchant-ad-step">
   <h3>3. محتوى الإعلان والمعاينة</h3>
   <label className="field">عنوان الإعلان<input required maxLength={80} value={title} onChange={e=>setTitle(e.target.value)} placeholder="مثال: عروض الأسبوع وصلت"/></label>
   <label className="field ad-upload-field">صورة أو فيديو الإعلان<input type="file" accept="image/*,video/mp4" onChange={chooseFile}/><small>{file?file.name:'صورة بأي صيغة يدعمها جهازك حتى 8 ميجابايت · تتحول إلى WebP · فيديو MP4 حتى 1.5 ميجابايت'}</small></label>
   <label className="ad-enable"><span><b>محتاج مساعدة في تصميم الإعلان</b><small>الإدارة تراجع طلب التصميم قبل بدء الحملة.</small></span><input type="checkbox" checked={design} onChange={e=>setDesign(e.target.checked)}/></label>
   <label className="field">ملاحظاتك (اختياري)<textarea maxLength={1000} value={notes} onChange={e=>setNotes(e.target.value)} placeholder="اكتب أي تفاصيل تساعد في تجهيز الإعلان."/></label>
   <PlacementPreview placement={pkg.placements[0]} row={{title,topics:inferTopics(title),placements:pkg.placements,target_kind:'business',target_value:business,areas:['all'],keywords:[],priority:50,quality:50}} source={src} type={file?.type} target={data.businesses.find(b=>b.id===business)?.name} query={query} setQuery={setQuery}/>
   <p className="studio-report-note">طلبك لا ينشر الإعلان تلقائيًا ولا يخصم أموالًا. الإدارة تراجع المحتوى وتحدد السعر النهائي، ولن يبدأ العرض قبل الموافقة والتحصيل.</p>
   <div className="merchant-ad-step-actions"><button type="button" className="btn secondary" onClick={()=>{setMsg('');setStep(2)}} disabled={busy}>رجوع</button><button className="btn" disabled={busy||!pkg}>{busy?'جاري إرسال الطلب…':'إرسال طلب الإعلان'}</button></div>
  </section>}
  {msg&&<p role="alert" className="studio-error">{msg}</p>}
 </form>;
}
export function MerchantGrowth({ready}){const [v,setV]=useState(0),[open,setOpen]=useState(false),[msg,setMsg]=useState(''),[busy,setBusy]=useState('');const d=useLoad(ready,()=>window.nargisGrowthRead(),v);const refresh=()=>setV(x=>x+1);
 return <Frame back="#mine" title="روّج لنشاطك" description="وصل لعملاء بيدوروا على منتجاتك وخدماتك في منطقتك."><p role="status">{msg}</p>{d.state!=='ready'?<Gate data={d} retry={refresh}/>:<><section className="panel growth-pitch"><h2>ظهور أذكى لنشاطك</h2><p>إعلانات مرتبطة باحتياجات السكان، ومعاينة قبل الحجز، ومتابعة فعلية للمشاهدات والضغطات.</p>{d.businesses.length&&d.packages.some(p=>p.enabled)?<button className="btn" onClick={()=>setOpen(x=>!x)}>{open?'إغلاق الطلب':'+ اطلب إعلان'}</button>:d.businesses.length?<p role="status">الترويج متوقف حاليًا: لا توجد باقات مفعّلة من الإدارة.</p>:<a className="btn" href="#mine">أضف نشاطًا معتمدًا أولًا</a>}</section>{open&&d.businesses.length>0&&<RequestForm data={d} onSaved={()=>{setOpen(false);setMsg('تم إرسال طلبك للإدارة.');refresh()}}/>}<h2>طلباتك</h2>{d.requests.map(r=><article className="panel studio-campaign-card" key={r.id}><h3>{r.title}</h3><span>{status[r.status]} · {fmt(r.quoted_price)}</span>{r.admin_message&&<p>{r.admin_message}</p>}{r.status==='quoted'&&<button className="btn" disabled={busy===r.id} onClick={async()=>{if(!confirm('توافق على سعر الحملة '+fmt(r.quoted_price)+'؟ لا يتم الدفع إلكترونيًا.'))return;setBusy(r.id);try{await window.nargisGrowthAccept(r.id,Number(r.quoted_price));setMsg('تم قبول السعر. الإدارة تتواصل معك للتحصيل.');refresh()}catch(e){setMsg(e.message)}finally{setBusy('')}}}>قبول السعر</button>}</article>)}{!d.requests.length&&<p>لسه مفيش طلبات إعلان.</p>}<h2>حملاتك ونتائجها</h2>{d.campaigns.map(c=><article className="panel studio-campaign-card" key={c.campaign_id}><h3>{c.title}</h3><span>{c.enabled&&c.approval_status==='approved'&&c.payment_status==='confirmed'&&Date.parse(c.starts_at)<=Date.now()&&Date.parse(c.ends_at)>Date.now()?'نشطة':Date.parse(c.ends_at)<=Date.now()?'منتهية':'غير نشطة أو مجدولة'}</span><small>{day(c.starts_at)} — {day(c.ends_at)}</small><div className="studio-card-metrics"><span>مشاهدات {c.impressions}</span><span>ضغطات {c.clicks}</span></div></article>)}{!d.campaigns.length&&<p>مفيش حملات مرتبطة بنشاطك حاليًا.</p>}</>}</Frame>
}
