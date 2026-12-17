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
  const [refreshRequired,setRefreshRequired]=useState(false);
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
      setRefreshRequired(false);
      setState('ready');
    }).catch(error=>{if(!controller.signal.aborted&&error?.name!=='AbortError'&&error?.code!=='NARGIS_ABORTED')setState('error');});
    return()=>controller.abort();
  },[ready,attempt]);

  const toggle=async section=>{
    if(busy)return;
    const nextEnabled=!section.is_enabled;
    setBusy(section.id);
    setNotice('');
    let saved;
    try{
      saved=await window.nargisSetSectionVisibility(section.id,nextEnabled,section.revision);
    }catch(error){
      setNotice(error?.message||'لم يتم حفظ التغيير. لم تتغير حالة القسم.');
      setAttempt(value=>value+1);
      setBusy('');
      return;
    }
    setSections(current=>current.map(row=>row.id===section.id?{...row,is_enabled:nextEnabled,revision:Number.isSafeInteger(Number(saved?.revision))?Number(saved.revision):row.revision}:row));
    setRefreshRequired(true);
    setNotice(nextEnabled?'تم حفظ إظهار القسم. جارٍ تحديث سجل التغييرات…':'تم حفظ إخفاء القسم مؤقتًا. جارٍ تحديث سجل التغييرات…');
    try{
      const data=await window.nargisAdminSectionsFeed();
      if(data?.state==='ready'){
        setSections(data.sections||[]);
        setAudit(data.audit||[]);
        setRefreshRequired(false);
        setNotice(nextEnabled?'تم إظهار القسم في التطبيقات وتحديث سجل التغييرات.':'تم إخفاء القسم مؤقتًا من التطبيقات وتحديث سجل التغييرات.');
      }else{
        setNotice(nextEnabled?'تم حفظ إظهار القسم، لكن تعذر تحديث سجل التغييرات.':'تم حفظ إخفاء القسم، لكن تعذر تحديث سجل التغييرات.');
      }
    }catch(error){
      setNotice(nextEnabled?'تم حفظ إظهار القسم، لكن تعذر تحديث سجل التغييرات.':'تم حفظ إخفاء القسم، لكن تعذر تحديث سجل التغييرات.');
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
          <div className="admin-section-actions">
            <button type="button" className={section.is_enabled?'btn secondary':'btn'} aria-pressed={section.is_enabled} aria-busy={busy===section.id} aria-describedby={busy===section.id?'admin-section-save-status':undefined} disabled={!!busy||refreshRequired} onClick={()=>toggle(section)}>
              {busy===section.id?'جارٍ الحفظ والتحديث…':section.is_enabled?'إخفاء القسم':'إظهار القسم'}
            </button>
            {busy===section.id?<span className="admin-section-row-status" id="admin-section-save-status" role="status">جارٍ حفظ التغيير. لا تغلق الصفحة حتى تنتهي العملية.</span>:null}
          </div>
        </article>)}
      </div>
      <p className="business-form-status admin-section-feedback" role="status" aria-live="polite">{notice}</p>
      {refreshRequired&&!busy?<button type="button" className="btn secondary admin-section-refresh" onClick={()=>setAttempt(value=>value+1)}>تحديث حالة الأقسام وسجل التغييرات</button>:null}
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
