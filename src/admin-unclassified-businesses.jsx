import React,{useEffect,useState} from 'react';

const statusLabel={approved:'منشور',pending:'قيد المراجعة',rejected:'مرفوض',suspended:'موقوف'};
const dateLabel=value=>{const date=new Date(value);return Number.isNaN(date.getTime())?'':date.toLocaleDateString('ar-EG');};

export default function AdminUnclassifiedBusinesses({ready}){
  const [state,setState]=useState('loading');
  const [rows,setRows]=useState([]);
  const [attempt,setAttempt]=useState(0);

  useEffect(()=>{
    if(!ready||typeof window.nargisAdminUnclassifiedBusinessesFeed!=='function')return;
    let cancelled=false;
    setState('loading');
    window.nargisAdminUnclassifiedBusinessesFeed().then(data=>{
      if(cancelled)return;
      if(data?.state!=='ready'){setState(data?.state||'error');return;}
      setRows(Array.isArray(data.businesses)?data.businesses:[]);
      setState('ready');
    }).catch(()=>{if(!cancelled)setState('error');});
    return()=>{cancelled=true;};
  },[ready,attempt]);

  return <main className="admin-sections-page">
    <a className="form-back" href="#admin-center">‹ العودة إلى الإدارة</a>
    <header className="business-form-heading">
      <small>إدارة النرجس</small>
      <h1>أنشطة بلا تخصص</h1>
      <p>قائمة الأنشطة التي لم يحدد أصحابها تخصصًا بعد. تظل ظاهرة في أقسامها الحالية ولا يتم تخمين تخصصاتها أو إخفاؤها.</p>
    </header>
    {state==='loading'?<div className="ux-queue-skeletons" role="status" aria-label="جاري تحميل الأنشطة">{[0,1,2].map(i=><div className="ux-content-skeleton ux-skeleton-queue" key={i} aria-hidden="true"><span className="ux-skeleton-media"/><div className="ux-skeleton-copy"><i/><i/><i/></div><span className="ux-skeleton-action"/></div>)}</div>:null}
    {state==='signed-out'?<section className="role-home-message"><b>سجّل الدخول</b><p>سجّل الدخول بحساب الإدارة لعرض القائمة.</p><a className="btn" href="#account">تسجيل الدخول</a></section>:null}
    {state==='unauthorized'?<section className="role-home-message"><b>لا توجد صلاحية إدارة</b><p>هذه الصفحة متاحة لأعضاء الإدارة المعتمدين فقط.</p></section>:null}
    {state==='error'?<section className="role-home-message" role="alert"><b>تعذر تحميل القائمة</b><p>تحقق من الاتصال وحاول مرة أخرى.</p><button className="btn secondary" type="button" onClick={()=>setAttempt(value=>value+1)}>إعادة المحاولة</button></section>:null}
    {state==='ready'?<>
      <section className="control-live-total"><b>{new Intl.NumberFormat('ar-EG').format(rows.length)}</b><span>نشاطًا يحتاج صاحبه إلى اختيار تخصص</span></section>
      {rows.length?<div className="admin-section-list">{rows.map(row=><article className="panel admin-section-card" key={row.id}>
        <div className="admin-section-copy"><span className="tag">{row.category}</span><h2>{row.name}</h2><p>{row.area} · {statusLabel[row.status]||row.status} · {dateLabel(row.createdAt)}</p></div>
      </article>)}</div>:<section className="role-home-message"><b>كل الأنشطة لديها تخصص</b><p>لا توجد أنشطة تحتاج استكمالًا حاليًا.</p></section>}
    </>:null}
  </main>;
}
