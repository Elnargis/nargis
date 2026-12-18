import React,{useEffect,useMemo,useState} from 'react';
import {PLACEMENTS,TOPICS,inferTopics,normalizeArabic,campaignHref,rankAds} from './ads-engine-v1.js';
import {CampaignCreative} from './smart-ads-ui.jsx';
import {placements,PlacementPreview} from './ads-preview.jsx';
const labels={pizza:'بيتزا',restaurant:'مطاعم',dessert:'حلويات وعصائر',market:'سوبر ماركت',produce:'خضار وفاكهة',ac:'تكييف',appliance:'أجهزة كهربائية',electrician:'كهرباء',plumbing:'سباكة',sanitary:'أدوات صحية',fitness:'رياضة وجيم',sportswear:'ملابس رياضية',nursery:'حضانة',kidswear:'ملابس أطفال',stationery:'مكتبات',furniture:'أثاث',moving:'نقل عفش',curtain:'ستائر',salonWomen:'كوافير حريمي',salonMen:'حلاقة رجالي',cosmetics:'مستحضرات تجميل',pharmacy:'صيدليات',services:'خدمات منزلية'};
const kinds=[['business','نشاط'],['product','منتج أو خدمة'],['offer','عرض'],['post','منشور'],['external','رابط خارجي آمن']];
const mime=['image/jpeg','image/png','image/webp','image/gif','video/mp4'];
const first=x=>Array.isArray(x)?x[0]||null:x||null;
const isoLocal=s=>{const d=new Date(s);return Number.isFinite(d.getTime())?new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16):''};
const money=n=>new Intl.NumberFormat('ar-EG',{maximumFractionDigits:2}).format(Number(n)||0)+' ج.م';
const number=n=>new Intl.NumberFormat('ar-EG').format(Number(n)||0);
const validMedia=m=>m&&mime.includes(m.media_type)&&typeof m.media_b64==='string'&&m.media_b64.length<=2000000&&/^[A-Za-z0-9+/]+={0,2}$/.test(m.media_b64);
const status=row=>row.approval_status==='rejected'?['off','مرفوضة']:row.approval_status!=='approved'?['pending','بانتظار قرار الإدارة']:!row.enabled?['off','موقوفة']:row.payment_status!=='confirmed'?['scheduled','بانتظار التحصيل']:Date.parse(row.ends_at)<=Date.now()?['ended','منتهية']:Date.parse(row.starts_at)>Date.now()?['scheduled','مجدولة']:['live','نشطة'];
const fresh=()=>({id:null,title:'',business_id:null,target_kind:'business',target_value:'',placements:[],topics:[],keywords:[],areas:['all'],starts_at:new Date().toISOString(),ends_at:new Date(Date.now()+7*86400000).toISOString(),enabled:false,approval_status:'draft',priority:50,quality:50});
function CampaignEditor({initial,renewal,onCancel,onSaved}){
 const [row,setRow]=useState(initial),[file,setFile]=useState(null),[source,setSource]=useState(''),[stored,setStored]=useState(null),[targets,setTargets]=useState([]),[businesses,setBusinesses]=useState([]),[error,setError]=useState(''),[targetError,setTargetError]=useState(false),[busy,setBusy]=useState(false);
 const b=first(initial.ad_bookings_v1);const trial=!!initial.id&&!renewal&&b!=null&&Number(b.agreed_amount)===0;
 const [price,setPrice]=useState(b&&!(renewal&&Number(b.agreed_amount)===0)?String(b.agreed_amount):''),[received,setReceived]=useState(b&&!renewal?String(b.received_amount):'0'),[booking,setBooking]=useState(b&&!renewal?b.status:'reserved');
 const [keywords,setKeywords]=useState((initial.keywords||[]).join('، ')),[previewSlot,setPreviewSlot]=useState(initial.placements?.[0]||'A01'),[previewQuery,setPreviewQuery]=useState('');
 const sourceId=renewal||initial.id;
 const update=(k,v)=>setRow(x=>({...x,[k]:v}));
 const toggle=(k,v)=>setRow(x=>({...x,[k]:x[k].includes(v)?x[k].filter(y=>y!==v):[...x[k],v]}));
 useEffect(()=>{let live=true;setTargets([]);setTargetError(false);window.nargisAdTargets(row.target_kind).then(values=>{if(live)setTargets(values)}).catch(()=>{if(live)setTargetError(true)});return()=>{live=false}},[row.target_kind]);
 useEffect(()=>{let live=true;if(['external','post'].includes(row.target_kind))window.nargisAdTargets('business').then(values=>{if(live)setBusinesses(values)}).catch(()=>{});return()=>{live=false}},[row.target_kind]);
 useEffect(()=>{let live=true;if(sourceId)window.nargisSmartAdCreative(sourceId).then(m=>{if(live&&validMedia(m))setStored(m)}).catch(()=>{});return()=>{live=false}},[sourceId]);
 useEffect(()=>{if(!file){setSource(stored?'data:'+stored.media_type+';base64,'+stored.media_b64:'');return;}const url=URL.createObjectURL(file);setSource(url);return()=>URL.revokeObjectURL(url)},[file,stored]);
 const target= row.target_kind==='external'?row.target_value:targets.find(t=>t.id===row.target_value)?.label||'';
 const suggested=inferTopics(row.title+' '+target);
 const chooseFile=e=>{const chosen=e.target.files?.[0],image=!!chosen&&String(chosen.type||'').startsWith('image/');if(chosen&&(!(image||chosen.type==='video/mp4')||(image?chosen.size>8*1024*1024:chosen.size>1500000))){e.target.value='';setFile(null);setError('الصور حتى 8 ميجابايت (وتتحول تلقائيًا إلى WebP)، والفيديو MP4 حتى 1.5 ميجابايت.');return;}setFile(chosen||null);setError('')};
 const selectedSlot=row.placements.includes(previewSlot)?previewSlot:row.placements[0]||previewSlot;
 const payload=()=>({title:row.title.trim(),business_id:['business','product','offer'].includes(row.target_kind)?null:row.business_id||null,target_kind:row.target_kind,target_value:row.target_value.trim(),placements:[...row.placements].sort(),topics:row.topics,keywords:[...new Set(keywords.split(/[،,;\n]+/).map(normalizeArabic).filter(Boolean))],areas:row.areas,starts_at:new Date(row.starts_at).toISOString(),ends_at:new Date(row.ends_at).toISOString(),enabled:row.enabled,approval_status:row.approval_status,priority:Number(row.priority),quality:Number(row.quality)});
 async function save(e){
  e.preventDefault();if(busy)return;setError('');setBusy(true);
  try{
   if(row.title.trim().length<2)throw Error('اكتب عنوان واضح للحملة.');
   if(!campaignHref(row))throw Error('اختار وجهة صحيحة.');
   if(row.target_kind!=='external'&&!targets.some(t=>t.id===row.target_value))throw Error('اختار وجهة منشورة ومتاحة.');
   if(!row.placements.length)throw Error('اختار مساحة إعلانية واحدة على الأقل.');
   if(row.placements.includes('A06')&&row.target_kind!=='offer')throw Error('مساحة العروض تحتاج وجهة من نوع عرض.');
   if(!row.areas.length)throw Error('اختار منطقة العرض.');
   if(row.placements.some(id=>['A04','A05','A07','A08','A09','A10'].includes(id))&&!row.topics.length&&!keywords.trim())throw Error('حدد التخصصات أو الكلمات المفتاحية للاستهداف.');
   if(row.placements.includes('A08')&&(!row.topics.length||(['external','post'].includes(row.target_kind)&&!row.business_id)))throw Error('إعلان التفاصيل يحتاج نشاط معلن وتخصصات محددة.');
   if(!Number.isFinite(Date.parse(row.starts_at))||!Number.isFinite(Date.parse(row.ends_at))||Date.parse(row.ends_at)<=Date.parse(row.starts_at))throw Error('تأكد من فترة الحملة.');
   if(!initial.id&&!file&&!stored)throw Error('ارفع ملف الإعلان.');
   let finance=null;
   if(price!==''||b){
    const due=Number(price),paid=Number(received);
    if(!Number.isFinite(due)||(trial?due!==0:due<=0)||due>9999999999.99||!Number.isFinite(paid)||paid<0||paid>due)throw Error('راجع مبلغ الحجز والتحصيل.');
    if(booking==='confirmed'&&paid!==due)throw Error('تأكيد التحصيل يتطلب استلام كامل مبلغ الحجز.');
    finance={agreed_amount:due,received_amount:paid,status:booking};
   }
   if(row.enabled&&row.approval_status==='approved'&&(!finance||finance.status!=='confirmed'))throw Error('أكد التحصيل الكامل أو اعتماد التجربة المجانية قبل تفعيل الحملة.');
   let creative=null;
   if(file?.type.startsWith('image/')){const prepared=await window.nargisPrepareListingPhotoV5(file),match=/^data:image\/webp;base64,([A-Za-z0-9+/]+={0,2})$/.exec(prepared||'');if(!match)throw Error('تعذر تحويل صورة الإعلان إلى WebP.');creative={media_type:'image/webp',media_b64:match[1]};}
   else if(file){creative={media_type:'video/mp4',media_b64:await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=reject;reader.readAsDataURL(file)})};}
   else if(renewal&&stored)creative={media_type:stored.media_type,media_b64:stored.media_b64};
   const data=payload();if(data.keywords.length>30||data.keywords.join(' ').length>2000)throw Error('حد الكلمات المفتاحية 30 كلمة أو عبارة.');
   const id=await window.nargisSmartAdSave(initial.id,data,creative,finance);
   await onSaved(id);
  }catch(e){setError(e.message||'تعذر حفظ الحملة.');}finally{setBusy(false)}
 }
 return <form className="panel smart-campaign-editor" onSubmit={save}>
  <div className="studio-editor-head"><h2>{renewal?'تجديد الحملة':initial.id?'تعديل الحملة':'حملة جديدة'}</h2><button type="button" className="btn secondary" onClick={onCancel} disabled={busy}>رجوع</button></div>
  <section className="studio-form-section"><h3>1. بيانات الإعلان</h3><label className="field">عنوان الإعلان<input required maxLength={80} value={row.title} onChange={e=>update('title',e.target.value)}/></label>
   <label className="field ad-upload-field">ملف الإعلان<input type="file" accept="image/*,video/mp4" onChange={chooseFile}/><small>{file?file.name:stored?'ملف الإعلان جاهز للمعاينة':'صورة بأي صيغة مدعومة حتى 8 ميجابايت · WebP تلقائيًا، أو فيديو MP4 حتى 1.5 ميجابايت · نسبة 5:2'}</small></label>
   <label className="field">نوع الوجهة<select value={row.target_kind} onChange={e=>setRow(x=>({...x,target_kind:e.target.value,target_value:'',business_id:null,placements:e.target.value==='offer'?x.placements:x.placements.filter(p=>p!=='A06')}))}>{kinds.map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
   {row.target_kind==='external'?<label className="field">رابط الوجهة<input type="url" required value={row.target_value} onChange={e=>update('target_value',e.target.value)}/></label>:<label className="field">الوجهة المنشورة<select aria-label="الوجهة المنشورة" required value={row.target_value} onChange={e=>update('target_value',e.target.value)}><option value="">{targetError?'تعذر تحميل الوجهات':'اختار الوجهة'}</option>{targets.map(x=><option key={x.id} value={x.id}>{x.label}</option>)}</select></label>}
   {['external','post'].includes(row.target_kind)&&<label className="field">النشاط المعلن (اختياري إلا لمساحة التفاصيل)<select value={row.business_id||''} onChange={e=>update('business_id',e.target.value||null)}><option value="">بدون نشاط مرتبط</option>{businesses.map(x=><option key={x.id} value={x.id}>{x.label}</option>)}</select></label>}
  </section>
  <section className="studio-form-section"><h3>2. المساحات الإعلانية</h3><p>اختار أماكن ظهور الحملة. كل مساحة لها معاينة مختلفة.</p><div className="studio-slot-options">{PLACEMENTS.map(p=><label key={p.id} className={row.placements.includes(p.id)?'chosen':''}><input type="checkbox" checked={row.placements.includes(p.id)} disabled={p.id==='A06'&&row.target_kind!=='offer'} onChange={()=>{toggle('placements',p.id);setPreviewSlot(p.id)}}/><span><b>{p.id} · {placements[p.id][0]}</b><small>{placements[p.id][1]}</small></span></label>)}</div></section>
  <section className="studio-form-section"><h3>3. الاستهداف الذكي</h3><div className="studio-topic-chips">{TOPICS.map(t=><button key={t} type="button" aria-pressed={row.topics.includes(t)} onClick={()=>toggle('topics',t)}>{labels[t]}</button>)}</div>
   {suggested.length>0&&<button type="button" className="btn secondary" onClick={()=>update('topics',[...new Set([...row.topics,...suggested])])}>إضافة التخصصات المقترحة: {suggested.map(t=>labels[t]).join('، ')}</button>}
   <label className="field">الكلمات المفتاحية<input maxLength={2000} placeholder="مثلاً: تكييف، صيانة تكييف" value={keywords} onChange={e=>setKeywords(e.target.value)}/></label>
   <div className="studio-topic-chips">{[['all','كل النرجس'],['n1','النرجس 1'],['n2','النرجس 2']].map(([k,v])=><button type="button" key={k} aria-pressed={row.areas.includes(k)} onClick={()=>setRow(x=>({...x,areas:k==='all'?['all']:x.areas.includes(k)?x.areas.filter(a=>a!==k):[...x.areas.filter(a=>a!=='all'),k]}))}>{v}</button>)}</div>
   <div className="studio-two-fields"><label className="field">أولوية الحجز<input type="number" min="0" max="100" value={row.priority} onChange={e=>update('priority',e.target.value)}/></label><label className="field">جودة الإعلان<input type="number" min="0" max="100" value={row.quality} onChange={e=>update('quality',e.target.value)}/></label></div>
  </section>
  <section className="studio-form-section"><h3>4. المعاينة المباشرة</h3><label className="field">المساحة<select aria-label="مساحة المعاينة" value={selectedSlot} onChange={e=>setPreviewSlot(e.target.value)}>{(row.placements.length?row.placements:PLACEMENTS.map(p=>p.id)).map(id=><option key={id} value={id}>{id} · {placements[id][0]}</option>)}</select></label>
   <PlacementPreview placement={selectedSlot} row={{...row,keywords:keywords.split(/[،,]+/)}} source={source} type={file?.type||stored?.media_type} target={target} query={previewQuery} setQuery={setPreviewQuery}/>
  </section>
  <section className="studio-form-section"><h3>5. الحجز والتحصيل</h3><div className="studio-two-fields"><label className="field">بداية العرض<input type="datetime-local" required value={isoLocal(row.starts_at)} onChange={e=>e.target.value&&update('starts_at',new Date(e.target.value).toISOString())}/></label><label className="field">نهاية العرض<input type="datetime-local" required value={isoLocal(row.ends_at)} onChange={e=>e.target.value&&update('ends_at',new Date(e.target.value).toISOString())}/></label></div>
   <div className="studio-two-fields"><label className="field">{trial?'التجربة المجانية (ج.م)':'سعر الحجز (ج.م)'}<input type="number" disabled={trial} min={trial?"0":".01"} max="9999999999.99" step=".01" value={price} onChange={e=>setPrice(e.target.value)}/></label><label className="field">المبلغ المحصل (ج.م)<input type="number" disabled={trial} min="0" max="9999999999.99" step=".01" value={received} onChange={e=>setReceived(e.target.value)}/></label></div>
   <label className="field">حالة الحجز<select aria-label="حالة الحجز" value={booking} onChange={e=>setBooking(e.target.value)}><option value="reserved">محجوز · بانتظار التحصيل</option><option value="confirmed">{trial?'اعتماد التجربة المجانية':'تم التحصيل بالكامل'}</option><option value="cancelled">ملغي</option></select></label>
   <label className="field">قرار الإدارة<select aria-label="قرار الإدارة" value={row.approval_status} onChange={e=>update('approval_status',e.target.value)}><option value="draft">مسودة</option><option value="approved">معتمد</option><option value="rejected">مرفوض</option></select></label>
   <label className="ad-enable"><span><b>تفعيل الحملة</b><small>لن تظهر إلا بعد الاعتماد والتحصيل وخلال فترة الحجز</small></span><input aria-label="تفعيل الحملة" type="checkbox" checked={row.enabled} onChange={e=>update('enabled',e.target.checked)}/></label>
  </section>
  {error&&<p role="alert" className="studio-error">{error}</p>}<button className="btn" type="submit" disabled={busy}>{busy?'جاري الحفظ…':'حفظ الحملة'}</button>
 </form>
}
export function SmartAdsStudio({ready,onLegacy}){
 const [data,setData]=useState(()=>window.nargisAdminReadCacheGet?.('smart-ads-admin')||{state:'loading',rows:[],stats:null}),[revision,setRevision]=useState(0),[editor,setEditor]=useState(null),[filter,setFilter]=useState('all'),[notice,setNotice]=useState(''),[pauseBusy,setPauseBusy]=useState(null);
 useEffect(()=>{if(!ready)return;let live=true,timer;const controller=new AbortController(),cached=window.nargisAdminReadCacheGet?.('smart-ads-admin');const onUpdated=e=>{if(live&&e.detail?.key==='smart-ads-admin')setData(e.detail.data)};const onInvalidate=e=>{if(e.detail?.key==='smart-ads-admin')setRevision(x=>x+1)};window.addEventListener('nargis-admin-data-updated',onUpdated);window.addEventListener('nargis-admin-cache-invalidated',onInvalidate);const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(new Error('ADMIN_READ_TIMEOUT'))},8000)});Promise.race([Promise.resolve().then(()=>window.nargisSmartAdAdminRead({signal:controller.signal})),timeout]).then(x=>{if(live)setData(x)}).catch(error=>{if(live&&!cached&&error?.code!=='NARGIS_STALE_READ'&&error?.name!=='AbortError'&&error?.code!=='NARGIS_ABORTED')setData({state:'error',rows:[],stats:null})}).finally(()=>clearTimeout(timer));return()=>{live=false;clearTimeout(timer);controller.abort();window.removeEventListener('nargis-admin-data-updated',onUpdated);window.removeEventListener('nargis-admin-cache-invalidated',onInvalidate)}},[ready,revision]);
 const rows=data.rows||[],stats=data.stats,statMap=useMemo(()=>new Map((stats||[]).map(x=>[x.campaign_id,x])),[stats]);
 const totals=rows.reduce((a,r)=>{const b=first(r.ad_bookings_v1);if(b){a.received+=Number(b.received_amount)||0;if(b.status!=='cancelled'){a.booked+=Number(b.agreed_amount)||0;a.openReceived+=Number(b.received_amount)||0;}}return a},{booked:0,received:0,openReceived:0});
 const start=()=>{setNotice('');setEditor({key:'new-'+Date.now(),initial:fresh(),renewal:null})};
 const edit=r=>{setNotice('');setEditor({key:r.id,initial:r,renewal:null})};
 const renew=r=>{const start=Math.max(Date.now(),Date.parse(r.ends_at)),duration=Math.max(86400000,Date.parse(r.ends_at)-Date.parse(r.starts_at));setEditor({key:'renew-'+r.id,renewal:r.id,initial:{...r,id:null,enabled:false,approval_status:'draft',payment_status:'pending',starts_at:new Date(start).toISOString(),ends_at:new Date(start+duration).toISOString()}})};
 const saved=async id=>{setEditor(null);setNotice('تم حفظ الحملة بنجاح');window.nargisSuccessV51?.('تم حفظ الحملة');setRevision(x=>x+1)};
 const review=(r,decision)=>{setNotice('');setEditor({key:'review-'+r.id+'-'+decision,initial:{...r,approval_status:decision,enabled:false},renewal:null})};
 async function pause(r){if(pauseBusy||!confirm('إيقاف الحملة؟ لن تظهر للسكان حتى إعادة تفعيلها.'))return;setPauseBusy(r.id);try{await window.nargisSmartAdPause(r.id);setNotice('تم إيقاف الحملة');setRevision(x=>x+1)}catch(e){setNotice(e.message||'تعذر الإيقاف')}finally{setPauseBusy(null)}}
 return <main className="smart-page ad-center smart-ads-studio"><a className="form-back" href="#admin-center">‹ رجوع</a><div className="ad-center-intro"><small>مركز الإعلانات الذكية</small><h1>إعلانات النرجس</h1><p>10 مساحات · حملات سياقية · تحصيل يدوي</p>{data.state==='ready'&&!editor&&<button className="btn" type="button" onClick={start}>+ حملة إعلانية جديدة</button>}</div>
 <p role="status">{notice}</p>
 {data.state!=='ready'?<section className="resident-empty">{data.state==='signed-out'?<a href="#account">سجّل الدخول</a>:data.state==='unauthorized'?'الإدارة فقط':data.state==='error'?<><p>تعذر تحميل مركز الإعلانات</p><button className="btn secondary" onClick={()=>setRevision(x=>x+1)}>حاول مرة تانية</button></>:'جاري تحميل الحملات…'}</section>:editor?<CampaignEditor key={editor.key} initial={editor.initial} renewal={editor.renewal} onCancel={()=>setEditor(null)} onSaved={saved}/>:<>
  <div className="studio-summary"><div><small>الحملات النشطة</small><b>{rows.filter(r=>status(r)[0]==='live').length}</b></div><div><small>إجمالي الحجوزات</small><b>{money(totals.booked)}</b></div><div><small>المبلغ المحصل</small><b>{money(totals.received)}</b></div><div><small>المبلغ المتبقي</small><b>{money(totals.booked-totals.openReceived)}</b></div><div><small>المشاهدات · 30 يوم</small><b>{stats===null?'غير متاح':number(stats.reduce((s,x)=>s+Number(x.impressions||0),0))}</b></div><div><small>الضغطات · 30 يوم</small><b>{stats===null?'غير متاح':number(stats.reduce((s,x)=>s+Number(x.clicks||0),0))}</b></div></div>
  <details className="panel studio-inventory"><summary>المساحات الإعلانية العشرة</summary><div className="studio-slot-options">{PLACEMENTS.map(p=><div key={p.id}><span><b>{p.id} · {placements[p.id][0]}</b><small>{placements[p.id][1]}</small></span><span className="ad-status">{rows.filter(r=>r.placements.includes(p.id)&&status(r)[0]==='live').length} نشطة</span></div>)}</div></details>
  <div className="studio-list-heading"><h2>الحملات ({rows.length})</h2><select aria-label="حالة الحملات" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">الكل</option><option value="pending">بانتظار قرار الإدارة</option><option value="live">نشطة</option><option value="scheduled">مجدولة أو بانتظار التحصيل</option><option value="off">مرفوضة أو موقوفة</option><option value="ended">منتهية</option></select></div>
  {rows.filter(r=>filter==='all'||status(r)[0]===filter).map(r=>{const [tone,label]=status(r),b=first(r.ad_bookings_v1),s=statMap.get(r.id);return <article key={r.id} className="panel studio-campaign-card"><div><h3>{r.title}</h3><span className={'ad-status ad-status-'+tone}>{label}</span></div><small>{r.placements.join(' · ')}</small><span>{new Date(r.starts_at).toLocaleDateString('ar-EG')} — {new Date(r.ends_at).toLocaleDateString('ar-EG')}</span><div className="studio-card-metrics"><span>{b&&Number(b.agreed_amount)===0?'تجربة مجانية':'التحصيل: '+money(b?.received_amount)}</span><span>الظهور: {stats===null?'غير متاح':number(s?.impressions)}</span><span>الضغطات: {stats===null?'غير متاح':number(s?.clicks)}</span></div><div className="studio-card-actions"><button className="btn" type="button" onClick={()=>edit(r)}>تعديل ومعاينة</button>{r.approval_status!=='approved'&&<button className="btn secondary" type="button" onClick={()=>review(r,'approved')}>مراجعة واعتماد</button>}{r.approval_status!=='rejected'&&<button className="btn secondary" type="button" onClick={()=>review(r,'rejected')}>مراجعة ورفض</button>}<button className="btn secondary" type="button" onClick={()=>renew(r)}>تجديد</button>{r.enabled&&<button className="btn secondary" type="button" disabled={pauseBusy===r.id} onClick={()=>pause(r)}>إيقاف</button>}</div></article>})}
  {!rows.filter(r=>filter==='all'||status(r)[0]===filter).length&&<section className="resident-empty"><b>مفيش حملات في الحالة دي</b><p>أضف حملة وحدد مكانها والاستهداف والحجز.</p></section>}
  <p className="studio-report-note">المبالغ المحصلة ليست صافي أرباح ولا تخصم رد المدفوعات تلقائيًا. المشاهدات والضغطات تقريبية للتحليل، دون سجل بحث أو ملف شخصي، وليست أساس فوترة تلقائية.</p>
  <button className="btn secondary studio-legacy" type="button" onClick={onLegacy}>الإعلانات السابقة</button>
 </>}
 </main>
}
