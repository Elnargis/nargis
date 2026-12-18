import React,{useEffect,useState} from 'react';

const dateText=value=>{
  const date=new Date(value);
  return Number.isNaN(date.getTime())?'':date.toLocaleString('ar-EG');
};

export default function AdminSections({ready}){
  const [state,setState]=useState('loading');
  const [sections,setSections]=useState([]);
  const [audit,setAudit]=useState([]);
  const [busy,setBusy]=useState('');
  const [notice,setNotice]=useState('');
  const [attempt,setAttempt]=useState(0);

  useEffect(()=>{
    if(!ready||typeof window.nargisAdminSectionsFeed!=='function')return;
    const controller=new AbortController();
    setState('loading');
    window.nargisAdminSectionsFeed({signal:controller.signal}).then(data=>{
      if(controller.signal.aborted)return;
      if(data?.state!=='ready'){setState(data?.state||'error');return;}
      setSections(Array.isArray(data.sections)?data.sections:[]);
      setAudit(Array.isArray(data.audit)?data.audit:[]);
      setState('ready');
    }).catch(error=>{if(!controller.signal.aborted&&error?.name!=='AbortError'&&error?.code!=='NARGIS_ABORTED')setState('error');});
    return()=>controller.abort();
  },[ready,attempt]);

  const toggle=async section=>{
    if(busy)return;
    setBusy(section.id);
    setNotice('');
    try{
      await window.nargisSetSectionVisibility(section.id,!section.is_enabled,section.revision);
      const data=await window.nargisAdminSectionsFeed();
      if(data?.state!=='ready')throw new Error('تعذر تحديث القائمة');
      setSections(data.sections||[]);
      setAudit(data.audit||[]);
      setNotice(!section.is_enabled?'تم إظهار القسم في التطبيقات.':'تم إخفاء القسم مؤقتًا من التطبيقات.');
    }catch(error){
      setNotice(error?.message||'تعذر حفظ التغيير. حدّث القائمة وحاول مرة أخرى.');
      setAttempt(value=>value+1);
    }finally{setBusy('');}
  };

  return <main className="admin-sections-page">
    <a className="form-back" href="#admin-center">‹ العودة إلى الإدارة</a>
    <header className="business-form-heading">
      <small>إدارة النرجس</small>
      <h1>إدارة أقسام التطبيق</h1>
      <p>تحكم من مكان واحد في ظهور الأدلة والقوائم في تطبيق السكان وتطبيق الأنشطة. الإخفاء مؤقت ولا يحذف أي بيانات أو ملفات أنشطة.</p>
    </header>
    {state==='loading'?<section className="role-home-message" role="status">جاري تحميل الأقسام…</section>:null}
    {state==='signed-out'?<section className="role-home-message"><b>سجّل الدخول</b><p>سجّل الدخول بحساب الإدارة لعرض إعدادات الأقسام.</p><a className="btn" href="#account">تسجيل الدخول</a></section>:null}
    {state==='unauthorized'?<section className="role-home-message"><b>لا توجد صلاحية إدارة</b><p>هذه الصفحة متاحة لأعضاء الإدارة المعتمدين فقط.</p></section>:null}
    {state==='error'?<section className="role-home-message" role="alert"><b>تعذر تحميل الأقسام</b><p>تحقق من الاتصال وحاول مرة أخرى.</p><button className="btn secondary" type="button" onClick={()=>setAttempt(value=>value+1)}>إعادة المحاولة</button></section>:null}
    {state==='ready'?<>
      <section className="control-live-total"><b>{sections.length}</b><span>قسم ودليل متاح للتحكم المركزي</span></section>
      <div className="admin-section-list">
        {sections.map(section=><article className="panel admin-section-card" key={section.id}>
          <div className="admin-section-copy">
            <span className={section.is_enabled?'tag':'tag muted'}>{section.is_enabled?'ظاهر في التطبيقات':'مخفي مؤقتًا'}</span>
            <h2>{section.name}</h2>
            <p>{section.description||'قسم من أقسام النرجس.'}</p>
          </div>
          <button type="button" className={section.is_enabled?'btn secondary':'btn'} aria-pressed={section.is_enabled} disabled={!!busy} onClick={()=>toggle(section)}>
            {busy===section.id?'جارٍ الحفظ…':section.is_enabled?'إخفاء القسم':'إظهار القسم'}
          </button>
        </article>)}
      </div>
      <p className="business-form-status" role="status" aria-live="polite">{notice}</p>
      <section className="panel admin-section-audit">
        <div className="role-home-section-title"><div><small>التغييرات المسجلة</small><h2>سجل ظهور الأقسام</h2></div></div>
        {audit.length?audit.map(row=><article className="admin-section-audit-row" key={row.id}>
          <strong>{sections.find(section=>section.id===row.section_id)?.name||row.section_id}</strong>
          <span>{row.previous_enabled?'ظاهر':'مخفي'} ← {row.new_enabled?'ظاهر':'مخفي'}</span>
          <small>{dateText(row.created_at)} · بواسطة حساب الأدمن {String(row.actor_id||'').slice(0,8)||'غير محدد'}</small>
        </article>):<p className="muted">لا توجد تغييرات مسجلة حتى الآن.</p>}
      </section>
    </>:null}
  </main>;
}
