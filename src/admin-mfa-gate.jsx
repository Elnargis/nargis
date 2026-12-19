import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';

export default function AdminMfaGate({active,ready,routeHash,children}){
  const exempt=/^#(?:account|recover|reset-password|auth-return)(?:\/|$)/.test(routeHash)||routeHash==='#admin-security';
  const [state,setState]=useState('checking');
  const [factors,setFactors]=useState([]);
  const [selected,setSelected]=useState('');
  const [code,setCode]=useState('');
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [attempt,setAttempt]=useState(0);
  const [checkedFor,setCheckedFor]=useState('');
  const checkSequence=useRef(0);
  const gateKey=routeHash+'|'+attempt;

  useEffect(()=>{
    if(!active||!ready||exempt){setState('allow');setFactors([]);setSelected('');setCheckedFor('');return;}
    let live=true;
    const check=async()=>{
      const sequence=++checkSequence.current;
      setState('checking');
      setMessage('');
      try{
        if(typeof window.nargisAdminMfaState!=='function')throw new Error('MFA gate unavailable');
        const result=await window.nargisAdminMfaState();
        if(!live||sequence!==checkSequence.current)return;
        if(!result||typeof result.isAdmin!=='boolean'||!['aal1','aal2'].includes(result.aal)||!Array.isArray(result.verified))throw new Error('Invalid MFA state');
        if(result.verified.some(f=>typeof f?.id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(f.id)))throw new Error('Invalid verified MFA factor');
        const verified=result.verified;
        if(!result?.isAdmin||result.aal==='aal2'||verified.length===0){
          setFactors([]);
          setSelected('');
          setCheckedFor(gateKey);
          setState('allow');
          return;
        }
        setFactors(verified);
        setSelected(current=>verified.some(f=>f.id===current)?current:verified[0].id);
        setCheckedFor(gateKey);
        setState('required');
      }catch{
        if(live&&sequence===checkSequence.current){setCheckedFor(gateKey);setState('error');}
      }
    };
    void check();
    const onAuthChanged=()=>{void check();};
    window.addEventListener('nargis-auth-changed',onAuthChanged);
    window.addEventListener('nargis-auth-session-updated',onAuthChanged);
    return()=>{
      live=false;
      window.removeEventListener('nargis-auth-changed',onAuthChanged);
      window.removeEventListener('nargis-auth-session-updated',onAuthChanged);
    };
  },[active,ready,exempt,routeHash,attempt]);

  useLayoutEffect(()=>{
    const legacyMain=document.getElementById('main');
    const hidden=active&&!exempt&&(!ready||state!=='allow'||checkedFor!==gateKey);
    if(legacyMain)legacyMain.style.visibility=hidden?'hidden':'';
    return()=>{if(legacyMain)legacyMain.style.visibility='';};
  },[active,ready,exempt,state,checkedFor,gateKey]);

  if(!active||exempt)return children;
  if(!ready||checkedFor!==gateKey||state==='checking')return <main className="smart-page"><section className="resident-empty panel" role="status" aria-live="polite">جارٍ التحقق من حماية حساب الإدارة…</section></main>;
  if(state==='allow')return children;
  if(state==='error')return <main className="smart-page"><section className="resident-empty panel"><h1>تعذر التحقق من حماية الإدارة</h1><p>لم نفتح صفحات الإدارة لأن حالة المصادقة الثنائية لم تُفحص بنجاح.</p><button className="btn" type="button" onClick={()=>setAttempt(value=>value+1)}>إعادة المحاولة</button><p><a href="#account">العودة إلى الحساب</a></p></section></main>;

  const submit=async event=>{
    event.preventDefault();
    if(busy||!factors.some(f=>f.id===selected)||!/^[0-9]{6}$/.test(code))return;
    setBusy(true);
    setMessage('');
    try{
      const challenge=await window.nargisAdminMfaChallenge(selected);
      if(!challenge?.id)throw new Error('challenge unavailable');
      await window.nargisAdminMfaVerify(selected,challenge.id,code);
      setCode('');
      setAttempt(value=>value+1);
      window.dispatchEvent(new Event('hashchange'));
    }catch{
      setMessage('الرمز غير صحيح أو انتهت صلاحيته. تحقق من تطبيق المصادقة وحاول مرة أخرى.');
    }finally{
      setBusy(false);
    }
  };

  return <main className="smart-page"><section className="resident-empty panel" aria-labelledby="admin-mfa-title">
    <h1 id="admin-mfa-title">تأكيد هوية مسؤول الإدارة</h1>
    <p>هذا الحساب فعّل المصادقة الثنائية. أدخل الرمز الحالي من تطبيق المصادقة قبل فتح أدوات الإدارة.</p>
    <form className="panel" onSubmit={submit}>
      {factors.length>1&&<label className="field">تطبيق المصادقة<select value={selected} onChange={event=>setSelected(event.target.value)}>{factors.map(f=><option key={f.id} value={f.id}>{f.friendly_name||'تطبيق المصادقة'}</option>)}</select></label>}
      <label className="field">رمز التحقق المكوّن من 6 أرقام<input autoComplete="one-time-code" inputMode="numeric" dir="ltr" pattern="[0-9]{6}" minLength={6} maxLength={6} value={code} onChange={event=>setCode(event.target.value.replace(/[^0-9]/g,'').slice(0,6))} required/></label>
      <button className="btn" type="submit" disabled={busy||code.length!==6}>{busy?'جارٍ التحقق…':'تأكيد ومتابعة'}</button>
      <p role="status" aria-live="polite">{message}</p>
    </form>
    <p className="muted">إذا فقدت الوصول، لا توجد إعادة ضبط ذاتية من هذه الشاشة. تواصل مع مالك النظام من قناة موثوقة لإجراء استرداد يدوي بعد التحقق من هويتك. لا تشارك رمزك مع أي شخص.</p>
    <a href="#account">العودة إلى الحساب</a>
  </section></main>;
}
