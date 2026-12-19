import React, { useEffect, useRef, useState } from 'react';
import {ListingPhoto,ListingPhotoEditor} from './listing-photo-v5.jsx';
import SpecialtyPicker from './business-specialty-picker.jsx';

export function BusinessForm({active,ready,routeHash,shared}) {
  const {Icon}=shared;
  const editId=(()=>{try{return routeHash.startsWith('#edit/')?(decodeURIComponent(routeHash.slice(6))||'__invalid__'):'';}catch{return '__invalid__';}})();
  const [state,setState]=useState('loading');
  const [config,setConfig]=useState({categories:[],specialties:[],directorySections:[],modes:{}});
  const [form,setForm]=useState({name:'',category_id:'shops',subcategory_id:'',area_id:'n1',description:'',public_location:'',hours_text:'',service_mode:'contact',public_phone:'',social_links:{facebook:'',instagram:'',tiktok:'',youtube:'',website:''},contact_consent:false,directory_section_ids:['shops']});
  const [notice,setNotice]=useState('');
  const [saving,setSaving]=useState(false);
  const [partialSaved,setPartialSaved]=useState(false);
  const [attempt,setAttempt]=useState(0);
  const [step,setStep]=useState(1);
  const formRef=useRef(null);
  const moveStep=n=>{setStep(n);setNotice('');requestAnimationFrame(()=>{formRef.current?.scrollIntoView({block:'start',behavior:'instant'});formRef.current?.querySelector('[data-step="'+n+'"] input')?.focus({preventScroll:true})});};
  useEffect(()=>{
    if(!active||!ready||typeof window.nargisBusinessFormData!=='function')return;
    let cancelled=false;const controller=new AbortController();setState('loading');setNotice('');setPartialSaved(false);
    window.nargisBusinessFormData(editId,{signal:controller.signal}).then(data=>{if(cancelled||controller.signal.aborted)return;if(data.state!=='ready'){setState(data.state||'error');return;}setConfig({categories:data.categories,specialties:data.specialties,directorySections:data.directorySections||[],modes:data.modes});setForm(data.business);setState('ready');})
      .catch(error=>{if(!cancelled&&!controller.signal.aborted&&error?.code!=='NARGIS_ABORTED'&&error?.name!=='AbortError')setState('error');});
    return()=>{cancelled=true;controller.abort();};
  },[active,ready,editId,attempt]);
  if(!active)return null;
  const set=(key,value)=>setForm(current=>({...current,[key]:value}));
  const specialties=config.specialties.filter(x=>x.category_id===form.category_id);
  const submit=async e=>{e.preventDefault();if(step!==2||saving||partialSaved)return;setSaving(true);setNotice('');try{const saved=await window.nargisSaveBusiness(editId,form);if(location.hash===routeHash){window.nargisSuccessV51?.(saved?.status==='approved'?'تم حفظ النشاط ونشر التعديلات':'تم حفظ النشاط. تابع حالته');setNotice('تم حفظ النشاط. تابع حالة النشر من أنشطتي.');location.hash='#mine';}}catch(error){if(error?.code==='NARGIS_BUSINESS_SAVED_DIRECTORY_SECTIONS_FAILED'){setPartialSaved(true);setNotice(error.message||'تم حفظ بيانات النشاط، لكن تعذر تحديث الأدلة. لا تعِد الإرسال.');}else setNotice(error?.message||'تعذر الحفظ. راجع البيانات وحاول مرة أخرى.');setSaving(false);}};
  return <div className="business-form-page">
    <a className="form-back" href="#mine">‹ رجوع لأنشطتي</a>
    <header className="business-form-heading"><small>النرجس بيزنس</small><h1>{editId?'تعديل النشاط':'أضف نشاطك'}</h1><p>{editId?'التعديلات العادية تظهر فورًا للنشاط المعتمد. تغييرات هوية النشاط تحتاج مراجعة.':'اعتماد النشاط لأول مرة فقط، ثم يمكنك النشر مباشرة.'}</p></header>
    {state==='loading'?<div className="business-form-skeleton" aria-label="جاري تجهيز النموذج"><i/><i/><i/><i/></div>:null}
    {state==='profile-required'?<section className="role-home-message"><b>كمّل بيانات حسابك أولًا</b><p>بعد حفظ الاسم ورقم الموبايل تقدر تضيف نشاطك.</p><a className="btn" href="#account">استكمال البيانات</a></section>:null}
    {state==='signed-out'?<section className="role-home-message"><b>سجّل الدخول لإضافة نشاط</b><p>لازم تستخدم حسابك قبل إرسال البيانات للمراجعة.</p><a className="btn" href="#account">تسجيل الدخول</a></section>:null}
    {state==='error'?<section className="role-home-message" role="status"><b>تعذر تجهيز النموذج</b><p>قد يكون النشاط غير متاح للتعديل أو تعذر الاتصال.</p><button type="button" className="btn secondary" onClick={()=>setAttempt(x=>x+1)}>حاول مرة تانية</button></section>:null}
    {state==='ready'?<form ref={formRef} className="business-form-card" onSubmit={submit}>
      <div className="business-step-indicator" aria-label={"الخطوة "+step+" من 2"}><span className={step===1?"active":""}>1. بيانات النشاط</span><span className={step===2?"active":""}>2. التواصل والمراجعة</span></div>
      <div className="business-form-step" data-step="1" hidden={step!==1}>
      <div className="lock-form-section"><Icon name="shop" size={20}/><h2>بيانات النشاط</h2></div>
      <label className="field">اسم النشاط<input name="name" required minLength="2" maxLength="40" value={form.name} onChange={e=>set('name',e.target.value)}/></label>
      <div className="business-form-row"><label className="field">نوع النشاط<select name="category_id" value={form.category_id} onChange={e=>{set('category_id',e.target.value);set('subcategory_id','');}}>{config.categories.map(([id,label])=>{const visible=config.directorySections.some(section=>section.id===id);return <option value={id} key={id} disabled={!visible}>{label}{visible?'':' · مخفي مؤقتًا'}</option>;})}</select></label><SpecialtyPicker Icon={Icon} items={specialties} value={form.subcategory_id||''} label="التخصص (اختياري)" placeholder="اختار تخصص" emptyLabel="بدون تخصص" onChange={value=>set('subcategory_id',value)}/></div>
      {config.directorySections.length?<fieldset className="business-directory-sections"><legend>الأدلة التي يظهر فيها نشاطك</legend><p className="muted">اختار حتى 4 أدلة إضافية مناسبة. التصنيف الأساسي يظل محفوظًا، وملف نشاطك واحد ولن يتكرر.</p><div className="business-directory-options">{config.directorySections.map(section=><label className="business-consent" key={section.id}><input type="checkbox" checked={(form.directory_section_ids||[]).includes(section.id)} onChange={e=>set('directory_section_ids',e.target.checked?[...new Set([...(form.directory_section_ids||[]),section.id])].slice(0,4):(form.directory_section_ids||[]).filter(id=>id!==section.id))}/><span>{section.name}</span></label>)}</div></fieldset>:null}
      <div className="business-form-row"><label className="field">المنطقة<select name="area_id" value={form.area_id} onChange={e=>set('area_id',e.target.value)}><option value="n1">النرجس 1 · 645 فدان</option><option value="n2">النرجس 2 · 309 فدان</option></select></label><label className="field">طريقة تقديم الخدمة<select name="service_mode" value={form.service_mode||'contact'} onChange={e=>set('service_mode',e.target.value)}>{Object.entries(config.modes).map(([id,label])=><option value={id} key={id}>{label}</option>)}</select></label></div>
      <label className="field">وصف النشاط<textarea name="description" required minLength="5" maxLength="500" value={form.description} onChange={e=>set('description',e.target.value)} placeholder="اكتب وصفًا مختصرًا يساعد الجيران على معرفة نشاطك."/></label>
      <button className="btn business-next" type="button" onClick={()=>{const fields=[...formRef.current.querySelectorAll('[data-step="1"] input,[data-step="1"] select,[data-step="1"] textarea')];if(fields.every(field=>field.reportValidity()))moveStep(2)}}>التالي: التواصل</button>
      </div>
      <div className="business-form-step" data-step="2" hidden={step!==2}>
      <details className="ux-fold" open={editId?true:undefined}><summary><span className="lock-form-section"><Icon name="home" size={20}/><span>المكان والمواعيد</span></span><small>اختياري</small></summary>
      <div className="business-form-row"><label className="field">عنوان أو معلم عام <small>اختياري</small><input name="public_location" maxLength="120" value={form.public_location||''} onChange={e=>set('public_location',e.target.value)} placeholder="مثال: بجوار ميدان معروف"/></label><label className="field">مواعيد العمل <small>اختياري</small><input name="hours_text" maxLength="120" value={form.hours_text||''} onChange={e=>set('hours_text',e.target.value)} placeholder="مثال: يوميًا من 10 ص إلى 8 م"/></label></div>
      </details>
      <div className="lock-form-section"><Icon name="phone" size={20}/><h2>التواصل مع الجيران</h2></div>
      <label className="field">رقم التواصل المعلن<input name="public_phone" type="tel" inputMode="numeric" pattern="01[0125][0-9]{8}" maxLength="11" required value={form.public_phone||''} onChange={e=>set('public_phone',e.target.value.replace(/[^0-9]/g,'').slice(0,11))} placeholder="01xxxxxxxxx"/><small>لن يظهر الرقم للجمهور إلا بعد اعتماد النشاط وموافقتك.</small></label>
      <label className="business-consent"><input type="checkbox" checked={form.contact_consent} onChange={e=>set('contact_consent',e.target.checked)} required/><span>أوافق على نشر رقم التواصل للجمهور بعد اعتماد النشاط. لن أضع عنوان منزلي أو بيانات خاصة بالآخرين.</span></label>
      <details className="ux-fold business-social-fields" open={editId?true:undefined}><summary><span className="lock-form-section"><Icon name="user" size={20}/><span>حسابات التواصل الاجتماعي</span></span><small>اختياري</small></summary>
        <p className="muted">أضف روابط صفحات نشاطك الرسمية. لن تظهر أي خانة تتركها فارغة.</p>
        <div className="business-form-row"><label className="field">Facebook<input type="url" inputMode="url" maxLength="300" placeholder="https://facebook.com/..." value={form.social_links?.facebook||''} onChange={e=>set('social_links',{...form.social_links,facebook:e.target.value})}/></label><label className="field">Instagram<input type="url" inputMode="url" maxLength="300" placeholder="https://instagram.com/..." value={form.social_links?.instagram||''} onChange={e=>set('social_links',{...form.social_links,instagram:e.target.value})}/></label></div>
        <div className="business-form-row"><label className="field">TikTok<input type="url" inputMode="url" maxLength="300" placeholder="https://tiktok.com/@..." value={form.social_links?.tiktok||''} onChange={e=>set('social_links',{...form.social_links,tiktok:e.target.value})}/></label><label className="field">YouTube<input type="url" inputMode="url" maxLength="300" placeholder="https://youtube.com/..." value={form.social_links?.youtube||''} onChange={e=>set('social_links',{...form.social_links,youtube:e.target.value})}/></label></div>
        <label className="field">الموقع الإلكتروني<input type="url" inputMode="url" maxLength="300" placeholder="https://example.com" value={form.social_links?.website||''} onChange={e=>set('social_links',{...form.social_links,website:e.target.value})}/></label>
      </details>
      <button type="button" className="btn secondary business-prev" onClick={()=>moveStep(1)} disabled={saving}>رجوع للبيانات</button>
      <button className="btn business-submit" type="submit" disabled={saving||partialSaved}>{saving?'جارٍ الإرسال…':partialSaved?'تم حفظ بيانات النشاط':editId?'حفظ التعديلات':'إرسال للاعتماد الأول'}</button><p className="business-form-status" role="status" aria-live="polite">{notice}</p>{partialSaved?<a className="form-back" href="#mine">العودة لأنشطتي دون إعادة الإرسال</a>:null}
      </div>
    </form>:null}
  </div>;
}
export function BusinessManage({active,ready,routeHash,shared}) {
  const {Icon,ReferenceCategoryArt,businessState}=shared;
  const parts=routeHash.slice(1).split('/');
  const mode=parts[0]==='manage'?'manage':parts[0]==='item'?'item':'';
  const type=mode==='item'?(parts[1]==='offers'||parts[1]==='catalog_items'?parts[1]:'__invalid__'):'catalog_items';
  const businessId=(()=>{try{return decodeURIComponent(mode==='manage'?parts[1]||'':parts[2]||'');}catch{return '__invalid__';}})();
  const itemId=(()=>{try{return mode==='item'?decodeURIComponent(parts[3]||''):'';}catch{return '__invalid__';}})();
  const [state,setState]=useState('loading');
  const [data,setData]=useState({business:null,items:[],offers:[]});
  const [metricsState,setMetricsState]=useState('loading'),[metricsRows,setMetricsRows]=useState([]),[metricsRetry,setMetricsRetry]=useState(0);
  const [item,setItem]=useState({name:'',title:'',kind:'product',description:'',price:'',old_price:'',available:true,starts_at:'',ends_at:''});
  const [notice,setNotice]=useState('');
  const [saving,setSaving]=useState(false);
  const [attempt,setAttempt]=useState(0);
  const [deleteBusy,setDeleteBusy]=useState(false);
  const [deleteNotice,setDeleteNotice]=useState('');
  useEffect(()=>{
    if(!active||!ready||!mode)return;
    let cancelled=false;const controller=new AbortController();setState('loading');setNotice('');
    const load=mode==='manage'?window.nargisBusinessManageFeed?.(businessId,{signal:controller.signal}):window.nargisBusinessItemFormData?.(type,businessId,itemId,{signal:controller.signal});
    if(!load||typeof load.then!=='function'){setState('error');return()=>controller.abort();}
    Promise.resolve(load).then(result=>{if(cancelled||controller.signal.aborted)return;if(result.state!=='ready'){setState(result.state||'error');return;}if(mode==='manage'){setData(result);setState('ready');}else{setData({business:result.business,items:[],offers:[]});setItem(result.item);setState('ready');}}).catch(error=>{if(!cancelled&&!controller.signal.aborted&&error?.name!=='AbortError'&&error?.code!=='NARGIS_ABORTED')setState('error');});
    return()=>{cancelled=true;controller.abort();};
  },[active,ready,mode,type,businessId,itemId,attempt]);
  useEffect(()=>{
    if(!active||!ready||mode!=='manage'||state!=='ready'||data.business?.status!=='approved'||data.business?.deleted_at){
      setMetricsState('idle');setMetricsRows([]);return;
    }
    let cancelled=false;const controller=new AbortController();setMetricsState('loading');setMetricsRows([]);
    const load=window.nargisBusinessMetrics?.(businessId,{signal:controller.signal});
    if(!load||typeof load.then!=='function'){setMetricsState('error');return()=>controller.abort();}
    Promise.resolve(load).then(rows=>{
      if(cancelled||controller.signal.aborted)return;
      if(!Array.isArray(rows))throw Error('invalid metrics response');
      setMetricsRows(rows);setMetricsState('ready');
    }).catch(error=>{
      if(!cancelled&&!controller.signal.aborted&&error?.name!=='AbortError'&&error?.code!=='NARGIS_ABORTED')setMetricsState('error');
    });
    return()=>{cancelled=true;controller.abort();};
  },[active,ready,mode,state,businessId,data.business?.status,data.business?.deleted_at,metricsRetry]);

  if(!active)return null;
  const money=value=>value==null||value===''?'السعر عند التواصل':`${new Intl.NumberFormat('ar-EG',{maximumFractionDigits:2}).format(Number(value))} ج.م`;
  const metricValue=event=>{const row=metricsRows.find(item=>item.event===event);return new Intl.NumberFormat('ar-EG').format(Number(row?.total)||0);};
  const dateValue=value=>{const date=new Date(value);return Number.isNaN(+date)?'':new Date(+date-date.getTimezoneOffset()*60000).toISOString().slice(0,16);};
  const set=(key,value)=>setItem(current=>({...current,[key]:value}));
  const deleted=Boolean(data.business?.deleted_at);
  const toggleBusinessVisibility=async()=>{
    if(deleteBusy)return;
    const restore=deleted;
    if(!window.confirm(restore?'إعادة نشر النشاط في دليل السكان؟':'إخفاء النشاط من دليل السكان؟ ستظل بياناته ومنتجاته محفوظة ويمكنك استعادته لاحقًا.'))return;
    setDeleteBusy(true);setDeleteNotice('');
    try{
      if(restore)await window.nargisRestoreBusiness(businessId);else await window.nargisSoftDeleteBusiness(businessId);
      window.nargisSuccessV51?.(restore?'تمت إعادة النشاط':'تم إخفاء النشاط');
      location.hash='#mine';
    }catch(error){setDeleteNotice(error?.message||'تعذر تنفيذ العملية. حاول مرة أخرى.');}
    finally{setDeleteBusy(false);}
  };
  const submit=async e=>{e.preventDefault();if(saving)return;setSaving(true);setNotice('');try{const saved=await window.nargisSaveBusinessItem(type,businessId,itemId,item);if(location.hash===routeHash){window.nargisSuccessV51?.(saved?.status==='approved'?'تم النشر بنجاح':'تم حفظ العنصر. تابع حالته');location.hash=!itemId&&saved?.status==='approved'&&saved?.id?'#item/'+type+'/'+encodeURIComponent(businessId)+'/'+encodeURIComponent(saved.id):'#manage/'+encodeURIComponent(businessId);}}catch(error){setNotice(error?.message||'تعذر الحفظ. راجع البيانات وحاول مرة أخرى.');setSaving(false);}};
  return <div className="business-manage-page">
    <a className="form-back" href={mode==='item'?`#manage/${encodeURIComponent(businessId)}`:'#mine'}>‹ {mode==='item'?'إدارة النشاط':'أنشطتي'}</a>
    {state==='loading'?<div className="business-form-skeleton" aria-label="جاري تحميل النشاط"><i/><i/><i/></div>:null}
    {state==='signed-out'?<section className="role-home-message"><b>سجّل الدخول للمتابعة</b><p>إدارة المنتجات والعروض مرتبطة بحساب صاحب النشاط.</p><a className="btn" href="#account">تسجيل الدخول</a></section>:null}
    {state==='unavailable'?<section className="role-home-message"><b>النشاط غير متاح لهذه العملية</b><p>تأكد من ملكية النشاط أو حالة اعتماده.</p><a className="btn secondary" href="#mine">العودة لأنشطتي</a></section>:null}
    {state==='error'?<section className="role-home-message" role="status"><b>تعذر تحميل بيانات النشاط</b><p>تحقق من الاتصال وحاول مرة أخرى.</p><button className="btn secondary" type="button" onClick={()=>setAttempt(x=>x+1)}>حاول مرة تانية</button></section>:null}
    {state==='ready'&&mode==='manage'?<>
      <header className="business-manage-heading"><small>{data.business?.area_id==='n2'?'النرجس 2':'النرجس 1'} · {deleted?'محذوف من دليل السكان':businessState[data.business?.status]||data.business?.status}</small><h1>{data.business?.name}</h1><p>{data.business?.description}</p>{deleted?<p className="notice">النشاط مخفي عن السكان. بياناته ومنتجاته محفوظة ويمكنك استعادته.</p>:null}<div className="business-manage-actions">{!deleted?<a className="btn secondary" href={`#edit/${encodeURIComponent(businessId)}`}>تعديل بيانات النشاط</a>:null}{!deleted&&data.business?.status==='approved'?<><a className="btn" href={`#item/catalog_items/${encodeURIComponent(businessId)}`}>إضافة منتج أو منيو</a><a className="btn business-offer-cta" href={`#item/offers/${encodeURIComponent(businessId)}`}>إنشاء عرض</a></>:null}<button className={deleted?'btn':'btn secondary'} type="button" disabled={deleteBusy} onClick={toggleBusinessVisibility}>{deleteBusy?'جارٍ التنفيذ…':deleted?'استعادة النشاط':'حذف النشاط من الدليل'}</button></div>{deleteNotice&&<p role="status">{deleteNotice}</p>}</header>
      {!deleted&&<section className="lock-tools" aria-label="أدوات النشاط"><h2>أدوات النشاط</h2><div className="lock-tools-grid">
        <a href={`#business-life/${encodeURIComponent(businessId)}`}><Icon name="home" size={21}/><span>الحالة والمواعيد</span></a>
        {data.business?.status!=='suspended'?<a href={`#photo/business/${encodeURIComponent(businessId)}`}><Icon name="shop" size={21}/><span>صورة النشاط</span></a>:null}
        {data.business?.status==='approved'?<><a href={`#merchant-inbox/${encodeURIComponent(businessId)}/0`}><Icon name="list" size={21}/><span>طلبات الجيران</span></a><a href={`#catalog-tools/${encodeURIComponent(businessId)}`}><Icon name="tag" size={21}/><span>إدارة المنتجات</span></a><a href={`#merchant05/${encodeURIComponent(businessId)}`}><Icon name="check" size={21}/><span>التوثيق والولاء</span></a></>:null}
        </div></section>}
      {!deleted&&data.business?.status==='approved'&&<a className="rating-feedback-link" href={`#rating-feedback/${encodeURIComponent(businessId)}`}><span>★ تقييمات نشاطك</span><small>آراء العملاء الخاصة ‹</small></a>}
      {!deleted&&data.business?.status==='approved'?<section className="business-metrics" aria-label="تفاعلات النشاط المسجلة خلال آخر 30 يومًا"><div><small>آخر 30 يومًا · تفاعلات مسجلة</small><b>حضور نشاطك</b></div>{(metricsState==='loading'||metricsState==='idle')?<div className="business-metrics-grid business-metrics-skeleton" role="status" aria-label="جاري تحميل الإحصائيات">{[0,1,2].map(i=><article key={i}><i/><i/></article>)}</div>:metricsState==='error'?<p className="business-metrics-error" role="status">تعذر تحميل الإحصائيات. <button className="btn secondary" type="button" onClick={()=>setMetricsRetry(value=>value+1)}>إعادة المحاولة</button></p>:<div className="business-metrics-grid">{[['view','مشاهدات'],['contact','نقرات التواصل'],['catalog','فتح المنتجات']].map(([key,label])=><article key={key}><strong>{metricValue(key)}</strong><span>{label}</span></article>)}</div>}</section>:null}
      {!deleted&&data.business?.status!=='approved'?<section className="role-home-message"><b>إضافة المنتجات والعروض متاحة بعد اعتماد النشاط</b><p>تقدر تعديل بيانات النشاط وإعادة تقديمه للمراجعة من هنا.</p></section>:null}
      {!deleted&&<><div className="role-home-section-title"><div><small>عناصر مرتبطة بهذا النشاط</small><h2>المنتجات والمنيو والخدمات</h2></div></div>
      {data.items?.length?<div className="managed-items">{data.items.map(row=><article className="managed-item" key={row.id}><ListingPhoto className="managed-item-icon" kind="product" id={row.id} fallback={<ReferenceCategoryArt name={row.kind==='service'?'tools':row.kind==='menu'?'bowl':'store'}/>}/><div><b>{row.name}</b><small>{row.kind==='menu'?'منيو':row.kind==='service'?'خدمة':'منتج'} · {businessState[row.status]||row.status}{row.available===false?' · غير متاح':''}</small><p>{row.description}</p></div><div className="managed-item-side"><strong>{money(row.price)}</strong>{row.status!=='suspended'?<a href={`#item/catalog_items/${encodeURIComponent(businessId)}/${encodeURIComponent(row.id)}`}>تعديل</a>:null}</div></article>)}</div>:<section className="role-home-message"><b>لا توجد منتجات أو خدمات بعد</b><p>أضف عناصر منشورة بعد اعتماد النشاط.</p></section>}
      <div className="role-home-section-title"><div><small>بيانات العروض الفعلية</small><h2>العروض</h2></div></div>
      {data.offers?.length?<div className="managed-items">{data.offers.map(row=><article className="managed-item" key={row.id}><ListingPhoto className="managed-item-icon offer" kind="offer" id={row.id} fallback={<ReferenceCategoryArt name="offer"/>}/><div><b>{row.title}</b><small>{businessState[row.status]||row.status} · حتى {row.ends_at?new Date(row.ends_at).toLocaleDateString('ar-EG'):''}</small><p>{row.description}</p></div><div className="managed-item-side"><strong>{money(row.price)}</strong>{row.status!=='suspended'?<a href={`#item/offers/${encodeURIComponent(businessId)}/${encodeURIComponent(row.id)}`}>تعديل</a>:null}</div></article>)}</div>:<section className="role-home-message"><b>لا توجد عروض بعد</b><p>أضف عرضًا بعد اعتماد النشاط.</p></section>}</>}
    </>:null}
    {state==='ready'&&mode==='item'?<>
      <header className="business-form-heading"><small>{data.business?.name}</small><h1>{type==='offers'?(itemId?'تعديل العرض':'إنشاء عرض'):(itemId?'تعديل عنصر':'إضافة منتج أو خدمة')}</h1><p>{itemId&&item.status!=='approved'?'تابع حالة المراجعة الحالية بعد الحفظ.':'ينشر المحتوى السليم مباشرة للنشاط المعتمد، مع إمكانية الرقابة اللاحقة.'}</p></header>
      <form className="business-form-card" onSubmit={submit} onInvalid={e=>{e.preventDefault();setNotice(e.target.validationMessage||'راجع البيانات المطلوبة.');e.target.focus();}}>
        <label className="field">{type==='offers'?'اسم العرض':'اسم المنتج أو الخدمة'}<input required minLength="2" maxLength="100" value={(type==='offers'?item.title:item.name)??''} onChange={e=>set(type==='offers'?'title':'name',e.target.value)}/></label>
        {type==='catalog_items'?<label className="field">نوع العنصر<select value={item.kind||'product'} onChange={e=>set('kind',e.target.value)}><option value="product">منتج</option><option value="menu">منيو</option><option value="service">خدمة</option></select></label>:null}
        <label className="field">الوصف {type==='offers'?null:<small>اختياري</small>}<textarea minLength={type==='offers'?5:undefined} required={type==='offers'} maxLength="500" value={item.description||''} onChange={e=>set('description',e.target.value)}/></label>
        <div className="business-form-row"><label className="field">السعر بالجنيه<input type="number" min="0" max="9999999999" step="0.01" required={type==='offers'} value={item.price??''} onChange={e=>set('price',e.target.value)}/></label>{type==='offers'?<label className="field">السعر السابق <small>اختياري</small><input type="number" min="0" max="9999999999" step="0.01" value={item.old_price??''} onChange={e=>set('old_price',e.target.value)}/></label>:null}</div>
        {type==='offers'?<><div className="v5-offer-period"><b>مدة العرض</b><div className="actions">{[1,3,7].map(days=><button key={days} type="button" className="btn secondary" onClick={()=>setItem(current=>{const start=new Date(current.starts_at);const valid=Number.isFinite(+start)?start:new Date();return {...current,starts_at:valid.toISOString(),ends_at:new Date(+valid+days*86400000).toISOString()}})}>{days===1?'يوم':days===3?'3 أيام':'أسبوع'}</button>)}</div>{Number(item.old_price)>Number(item.price)&&Number(item.old_price)>0&&item.price!==''?<p role="status">خصم {Math.round((1-Number(item.price)/Number(item.old_price))*100)}٪</p>:null}</div><div className="business-form-row"><label className="field">بداية العرض<input type="datetime-local" required value={dateValue(item.starts_at)} onChange={e=>set('starts_at',e.target.value)}/></label><label className="field">نهاية العرض<input type="datetime-local" required value={dateValue(item.ends_at)} onChange={e=>set('ends_at',e.target.value)}/></label></div></>:<label className="business-consent"><input type="checkbox" checked={item.available!==false} onChange={e=>set('available',e.target.checked)}/><span>العنصر متاح للجمهور</span></label>}
        <button className="btn business-submit" type="submit" disabled={saving}>{saving?'جارٍ الإرسال…':itemId?'حفظ التعديلات':'نشر الآن'}</button><p className="business-form-status" role="status" aria-live="polite">{notice}</p>
      </form>
      {itemId&&item.status==='approved'?<ListingPhotoEditor key={type+itemId} kind={type==='offers'?'offer':'product'} id={itemId}/>:<p className="muted">يمكنك إضافة صورة مستقلة بعد نشر العنصر.</p>}
    </>:null}
  </div>;
}
