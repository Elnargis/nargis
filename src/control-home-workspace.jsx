export function createControlHome(shared) {
  const {useRoleHomeFeed,applications,referenceArt,Icon,ContentSkeleton,controlLinks}=shared;
  return function ControlHome({active,ready}) {
    const {feed,retry}=useRoleHomeFeed('control',active,ready);
    if(!active)return null;
    const branding=applications.control;
    const login=<section className="role-home-message"><b>{feed.state==='unauthorized'?'الحساب غير مخوّل للإدارة':'سجّل الدخول للمتابعة'}</b><p>{feed.state==='unauthorized'?'قدّم طلب صلاحية الإدارة من حسابك؛ يراجع المالك الطلب.':'استخدم حسابك للوصول إلى بياناتك المحفوظة.'}</p><a className="btn" href="#account">{feed.state==='unauthorized'?'طلب صلاحية الإدارة':'تسجيل الدخول'}</a></section>;
    return <div className="role-home control-home">
      <section className="role-home-hero"><div className="role-home-brand"><img src={referenceArt+"control-symbol.webp"} alt="" width="48" height="48"/><span><small>{branding.name}</small><b>{branding.tagline}</b></span></div><span className="role-home-kicker">مركز الإشراف</span><h1>لوحة المراجعة</h1><p>راقب المحتوى المنشور والبلاغات واعتماد الأنشطة الجديدة من مكان واحد.</p></section>
      {feed.state==='loading'?<div className="ux-queue-skeletons" role="status" aria-label="جاري تحميل البيانات">{[0,1,2].map(i=><ContentSkeleton key={i} kind="queue"/>)}</div>:null}
      {feed.state==='error'?<section className="role-home-message" role="status"><b>تعذر تحميل البيانات</b><p>تحقق من الاتصال وحاول مرة أخرى.</p><button className="btn secondary" type="button" onClick={retry}>إعادة المحاولة</button></section>:null}
      {feed.state==='signed-out'||feed.state==='unauthorized'?login:null}
      {feed.state==='ready'?<>
        <section className="control-live-total"><b>{new Intl.NumberFormat('ar-EG').format(feed.total||0)}</b><span>عنصر ينتظر المراجعة حسب قوائم الإدارة</span></section>
        <div className="role-home-section-title"><div><small>أعداد فعلية من قاعدة البيانات</small><h2>مراجعة وإشراف</h2></div><a href="#audit-log">سجل القرارات</a></div>
        <div className="control-queue-grid">{controlLinks.map(([href,label,icon,keys],i)=>{const count=keys.reduce((sum,key)=>sum+Number(feed.queue?.[key]||0),0);return <a href={href} key={href} className={`control-queue tone-${i%6+1}`}><span><Icon name={icon} size={22}/></span><b>{label}</b>{keys.length?<strong>{new Intl.NumberFormat('ar-EG').format(count)}</strong>:null}<small>{keys.length?'عنصر بانتظار الإجراء':'فتح القائمة'}</small></a>;})}</div>
        <div className="role-home-shortcuts"><a href="#ratings-admin"><span aria-hidden="true">★</span> تقييمات الأنشطة</a><a href="#admin-accounts/0"><Icon name="user" size={20}/> إدارة الحسابات</a><a href="#admin-businesses-control/0"><Icon name="briefcase" size={20}/> التحكم في الأنشطة</a><a href="#admin-control-audit/0"><Icon name="clipboard-list" size={20}/> سجل قرارات التحكم</a><a href="#ads-admin"><Icon name="tag" size={20}/> إدارة الإعلانات</a><a href="#growth-admin"><Icon name="tag" size={20}/> طلبات الإعلانات والباقات</a><a href="#broadcast-admin"><Icon name="bell" size={20}/> إرسال الإشعارات</a><a href="#taxonomy"><Icon name="list" size={20}/> التصنيفات والتخصصات</a><a href="#admin-sections"><Icon name="list" size={20}/> إدارة أقسام التطبيق</a><a href="#account"><Icon name="user" size={20}/> الحساب والإعدادات</a></div>
      </>:null}
    </div>;
  };
}
