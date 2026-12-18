import React,{useEffect,useState} from 'react';
import {mimeTypes,adHref,BackLink,AdCreative} from './smart-navigation.jsx';
import {SmartAdsStudio} from './smart-ads-studio.jsx';
const blank=slot=>({slot,title:'',media_type:'image/webp',target_kind:'business',target_value:'',enabled:false,starts_at:new Date().toISOString(),ends_at:new Date(Date.now()+7*86400000).toISOString()});
const localDate=s=>{const d=new Date(s);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16)};
const adKinds=[['business','نشاط'],['product','منتج أو خدمة'],['offer','عرض'],['post','منشور'],['external','رابط خارجي HTTPS']];
const adStatus=row=>!row?.title?['empty','متاحة']:!row.enabled?['off','غير مفعّلة']:Date.parse(row.ends_at)<=Date.now()?['ended','منتهية']:Date.parse(row.starts_at)>Date.now()?['scheduled','مجدولة']:['live','نشطة'];
function AdPlacementPreview({row,initial,file,preview,targets}){
 const target=targets.find(t=>t.id===row.target_value);
 const kind=adKinds.find(([key])=>key===row.target_kind)?.[1];
 const href=adHref(row);
 return <section className="ad-placement" aria-label="معاينة الإعلان داخل تطبيق السكان">
  <div className="ad-placement-heading"><div><h3>معاينة مباشرة</h3><p>الرئيسية في تطبيق السكان · بعد البحث وقبل بانر النرجس</p></div><span className="ad-preview-chip">معاينة</span></div>
  <div className="ad-preview-mobile" dir="rtl">
   <div className="ad-preview-top"><img src="assets/visual-lock/resident-logo.webp" alt="النرجس"/><span>النرجس 1 و 2</span></div>
   <div className="ad-preview-search">بتدور على محل أو خدمة؟ <span aria-hidden="true">⌕</span></div>
   <section className="home-ad-section" aria-label="موضع الإعلان"><div className="resident-section-head"><h2>إعلانات الحي</h2><small>إعلان</small></div><div className="home-ad-frame" data-ad-preview-slot={row.slot}><AdCreative row={row} sourceRow={initial} src={preview} mediaType={file?.type} preview/></div><div className="ad-preview-dots" aria-label={'المساحة '+row.slot+' من 3'}>{[1,2,3].map(n=><i key={n} data-active={n===row.slot}/>)}</div></section>
   <div className="ad-preview-next"><img src="assets/hd/commerce-v4-market.svg" alt=""/><span>بانر النرجس الرئيسي</span></div>
  </div>
  <div className="ad-preview-target"><small>الوجهة عند الضغط</small><strong>{href?(row.target_kind==='external'?row.target_value:target?.label||'جاري تحميل الوجهة…'):'لم يتم تحديد الوجهة'}</strong><span>{kind} · المعاينة هنا لا تفتح تطبيق السكان ولا تنشر الإعلان.</span></div>
 </section>
}
function AdEditor({initial,onChange,active}){
 const [row,setRow]=useState(initial),[file,setFile]=useState(null),[preview,setPreview]=useState(null),[targets,setTargets]=useState([]),[busy,setBusy]=useState(false),[msg,setMsg]=useState('');
 const update=(k,v)=>setRow(x=>({...x,[k]:v}));
 useEffect(()=>{const controller=new AbortController();setTargets([]);if(active)window.nargisAdTargets(row.target_kind,{signal:controller.signal}).then(t=>{if(!controller.signal.aborted)setTargets(t)}).catch(error=>{if(error?.code!=='NARGIS_ABORTED'&&error?.name!=='AbortError'&&!controller.signal.aborted)setTargets([])});return()=>controller.abort()},[row.target_kind,active]);
 useEffect(()=>{if(!file){setPreview(null);return}const u=URL.createObjectURL(file);setPreview(u);return()=>URL.revokeObjectURL(u)},[file]);
 const href=adHref(row);
 const chooseFile=e=>{const selected=e.target.files[0]||null;setMsg('');if(selected&&(!mimeTypes.includes(selected.type)||selected.size>1500000)){e.target.value='';setFile(null);setMsg('اختار صورة أو GIF أو MP4 بحجم لا يزيد عن 1.5 ميجابايت');return}setFile(selected)};
 async function save(e){e.preventDefault();if(busy)return;setMsg('');setBusy(true);try{if(row.title.trim().length<2)throw Error('اكتب عنوانًا واضحًا للإعلان');if(!href)throw Error('اختار وجهة صحيحة');if(row.target_kind!=='external'&&!targets.some(t=>t.id===row.target_value))throw Error('الوجهة غير منشورة أو غير متاحة');if(!initial.title&&!file)throw Error('ارفع ملف الإعلان');const data={title:row.title.trim(),target_kind:row.target_kind,target_value:row.target_value,enabled:row.enabled,starts_at:new Date(row.starts_at).toISOString(),ends_at:new Date(row.ends_at).toISOString()};if(new Date(data.ends_at)<=new Date(data.starts_at))throw Error('وقت النهاية يجب أن يلي البداية');if(file){if(!mimeTypes.includes(file.type)||file.size>1500000)throw Error('الحد الأقصى للملف 1.5 ميجابايت');data.media_type=file.type;data.media_b64=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=reject;reader.readAsDataURL(file)})}await window.nargisAdSave(row.slot,data);window.nargisSuccessV51?.('تم حفظ الإعلان');setFile(null);onChange(row.slot,'تم حفظ الإعلان')}catch(e){setMsg(e.message||'تعذر الحفظ')}finally{setBusy(false)}}
 return <form className="panel ad-editor" onSubmit={save}>
 <div className="ad-editor-heading"><div><small>المساحة الإعلانية {row.slot} من 3</small><h2>الإعلان {row.slot}</h2></div><span className={'ad-status ad-status-'+adStatus(initial)[0]}>{adStatus(initial)[1]}</span></div>
 <label className="field">العنوان<input required maxLength={80} value={row.title} placeholder="عنوان واضح للإعلان" onChange={e=>update('title',e.target.value)}/></label>
 <label className="field ad-upload-field">ملف الإعلان<input type="file" accept={mimeTypes.join(',')} onChange={chooseFile}/><small>{file?file.name:'صورة أو GIF أو MP4 · حتى 1.5 ميجابايت · النسبة المناسبة 5:2'}</small></label>
 <div className="ad-form-section"><h3>الوجهة</h3><label className="field">نوع الوجهة<select value={row.target_kind} onChange={e=>{setRow(x=>({...x,target_kind:e.target.value,target_value:''}))}}>{adKinds.map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
 {row.target_kind==='external'?<label className="field">الرابط<input type="url" required value={row.target_value} onChange={e=>update('target_value',e.target.value)}/></label>:<label className="field">اختر الوجهة المنشورة<select required value={row.target_value} onChange={e=>update('target_value',e.target.value)}><option value="">اختر…</option>{targets.map(t=><option key={t.id} value={t.id}>{t.label}</option>)}</select></label>}</div>
 {active&&<AdPlacementPreview row={row} initial={initial} file={file} preview={preview} targets={targets}/>}
 <div className="ad-form-section"><h3>مدة العرض</h3><label className="field">البداية<input type="datetime-local" required value={localDate(row.starts_at)} onChange={e=>e.target.value&&update('starts_at',new Date(e.target.value).toISOString())}/></label><label className="field">النهاية<input type="datetime-local" required value={localDate(row.ends_at)} onChange={e=>e.target.value&&update('ends_at',new Date(e.target.value).toISOString())}/></label></div>
 <label className="ad-enable"><span><b>تفعيل الإعلان</b><small>يظهر خلال الفترة المحددة بعد الحفظ</small></span><input type="checkbox" checked={row.enabled} onChange={e=>update('enabled',e.target.checked)}/></label>
 <button className="btn" disabled={busy}>حفظ</button>
 {initial.title&&<button type="button" disabled={busy} className="btn secondary" onClick={async()=>{if(!confirm('حذف الإعلان؟'))return;setBusy(true);try{await window.nargisAdDelete(row.slot);window.nargisSuccessV51?.('تم حذف الإعلان');onChange(row.slot,'تم حذف الإعلان')}catch{setMsg('تعذر الحذف')}finally{setBusy(false)}}}>حذف الإعلان</button>}
 <p role="status">{msg}</p></form>
}
function LegacyAdminAds({ready,onSmart}){
 const [data,setData]=useState({state:'loading'}),[version,setVersion]=useState(0),[slotVersions,setSlotVersions]=useState({}),[notice,setNotice]=useState(''),[selected,setSelected]=useState(1);
 useEffect(()=>{if(!ready)return;const controller=new AbortController();Promise.resolve().then(()=>window.nargisAdsRead(true,{signal:controller.signal})).then(r=>{if(!controller.signal.aborted)setData(r)}).catch(()=>{if(!controller.signal.aborted)setData({state:'error'})});return()=>controller.abort()},[ready,version]);
 const changed=async(slot,message)=>{setNotice(message);try{const latest=await window.nargisAdsRead(true);if(latest.state!=='ready'){setData(latest);return;}setData(current=>current.state==='ready'?{...current,rows:[...current.rows.filter(r=>r.slot!==slot),...latest.rows.filter(r=>r.slot===slot)]}:latest);setSlotVersions(v=>({...v,[slot]:(v[slot]||0)+1}));}catch{setNotice(message+'، لكن تعذر تحديث المعاينة. أعد تحميل الصفحة بعد حفظ مسوداتك.');}};
 const rows=data.state==='ready'?[1,2,3].map(i=>data.rows.find(r=>r.slot===i)||blank(i)):[];
 return <main className="smart-page ad-center"><BackLink fallback="#admin-center"/><div className="ad-center-intro"><small>إدارة الحملات</small><h1>إعلانات الرئيسية السابقة</h1><button className="btn secondary" type="button" onClick={onSmart}>مركز الإعلانات الذكية</button><p>3 مساحات إعلانية سابقة في تطبيق السكان.</p>{data.state==='ready'&&<div className="ad-center-stats"><span><b>{rows.filter(r=>adStatus(r)[0]==='live').length}</b> نشطة</span><span><b>{rows.filter(r=>adStatus(r)[0]==='scheduled').length}</b> مجدولة</span><span><b>{rows.filter(r=>!r.title).length}</b> متاحة</span></div>}</div><p role="status" aria-live="polite">{notice}</p>
 {data.state==='ready'?<><div className="ad-slot-picker" aria-label="المساحات الإعلانية">{rows.map(r=><button type="button" key={r.slot} aria-pressed={selected===r.slot} onClick={()=>setSelected(r.slot)}><b>الإعلان {r.slot}</b><span className={'ad-status ad-status-'+adStatus(r)[0]}>{adStatus(r)[1]}</span></button>)}</div>{rows.map(r=><div key={r.slot} className="ad-slot-panel" hidden={selected!==r.slot}><AdEditor key={r.slot+'-'+(slotVersions[r.slot]||0)} initial={r} active={selected===r.slot} onChange={changed}/></div>)}</>:<section className="resident-empty">{data.state==='signed-out'?<a href="#account">سجّل الدخول</a>:data.state==='unauthorized'?'الإدارة فقط':data.state==='error'?<><p>تعذر تحميل الإعلانات</p><button type="button" className="btn secondary" onClick={()=>{setData({state:'loading'});setVersion(v=>v+1)}}>إعادة المحاولة</button></>:'جاري التحميل…'}</section>}</main>
}
export function AdminAds({ready}){const [legacy,setLegacy]=useState(false);return legacy?<LegacyAdminAds ready={ready} onSmart={()=>setLegacy(false)}/>:<SmartAdsStudio ready={ready} onLegacy={()=>setLegacy(true)}/>}
