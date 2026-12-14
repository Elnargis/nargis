export function createBusinessHome(shared) {
  const {useRoleHomeFeed,applications,referenceArt,Icon,ContentSkeleton,ApprovedBusinessPhoto,businessState}=shared;
  return function BusinessHome({active,ready}) {
    const {feed,retry}=useRoleHomeFeed('business',active,ready);
    if(!active)return null;
    const branding=applications.business;
    const login=<section className="role-home-message"><b>{feed.state==='unauthorized'?'الحساب غير مخوّل للإدارة':'سجّل الدخول للمتابعة'}</b><p>{feed.state==='unauthorized'?'قدّم طلب صلاحية الإدارة من حسابك؛ يراجع المالك الطلب.':'استخدم حسابك للوصول إلى بياناتك المحفوظة.'}</p><a className="btn" href="#account">{feed.state==='unauthorized'?'طلب صلاحية الإدارة':'تسجيل الدخول'}</a></section>;
    return <div className="role-home business-home">
      <section className="role-home-hero"><div className="role-home-brand"><img src={referenceArt+"business-symbol.webp"} alt="" width="48" height="48"/><span><small>{branding.name}</small><b>{branding.tagline}</b></span></div><span className="role-home-kicker">مساحة صاحب النشاط</span><h1>إدارة نشاطك</h1><p>تابع حالة نشاطك وأكمل تحديث بياناته بسرعة.</p></section>
      {feed.state==='loading'?<div className="ux-owned-skeletons" role="status" aria-label="جاري تحميل البيانات">{[0,1,2].map(i=><ContentSkeleton key={i} kind="owned"/>)}</div>:null}
      {feed.state==='error'?<section className="role-home-message" role="status"><b>تعذر تحميل البيانات</b><p>تحقق من الاتصال وحاول مرة أخرى.</p><button className="btn secondary" type="button" onClick={retry}>إعادة المحاولة</button></section>:null}
      {feed.state==='signed-out'||feed.state==='unauthorized'?login:null}
      {feed.state==='profile-required'?<section className="role-home-message"><b>كمّل بياناتك للبدء</b><p>سجّل اسمك ورقم تليفونك أولًا، ثم أضف نشاطك.</p><a className="btn" href="#account">استكمال البيانات</a></section>:null}
      {feed.state==='ready'&&feed.businesses.some(b=>!b.subcategoryId)?<section className="panel business-specialty-required" role="alert"><span className="tag">مطلوب استكمال البيانات</span><h2>اختار تخصصًا لكل نشاط</h2><p>قبل متابعة إدارة أنشطتك، لازم تحدد تخصص كل نشاط قديم. نشاطك يظل ظاهرًا في قسمه الحالي لحد ما تختار التخصص.</p>{feed.businesses.filter(b=>!b.subcategoryId).map(item=><article className="owned-business" key={item.id}><div className="owned-business-copy"><small>{item.area} · {item.category}</small><b>{item.name}</b><span>لم يتم اختيار تخصص بعد</span></div><a className="btn" href={'#edit/'+encodeURIComponent(item.id)}>اختيار التخصص</a></article>)}</section>:null}
       {feed.state==='ready'&&!feed.businesses.some(b=>!b.subcategoryId)?<>
        <div className="role-home-section-title"><div><h2>أنشطتك</h2></div><a href="#business/new">إضافة نشاط</a></div>
        {feed.businesses.length?<div className="owned-businesses">{feed.businesses.map((b,i)=><article className="owned-business" key={b.id}><ApprovedBusinessPhoto businessId={b.id} index={i} className="owned-business-photo"/><div className="owned-business-copy"><small>{b.area} · {b.category}</small><b>{b.name}</b><span className={`business-state state-${b.status}`}>{businessState[b.status]||'الحالة قيد التحقق'}{b.paused?' · متوقف مؤقتًا':''}</span></div><a className="owned-business-action" href={`#manage/${encodeURIComponent(b.id)}`}>إدارة</a><a className="owned-business-quality" href={`#rating-feedback/${encodeURIComponent(b.id)}`}>التقييمات والجودة</a>{b.status==='rejected'?<a className="owned-business-edit" href={`#edit/${encodeURIComponent(b.id)}`}>تعديل وإعادة التقديم</a>:null}</article>)}</div>:<section className="role-home-message"><b>لسه ما أضفتش نشاطًا</b><p>أضف محلًا أو خدمة أو مشروعًا منزليًا لبدء المراجعة.</p><a className="btn" href="#business/new">إضافة أول نشاط</a></section>}
        <div className="role-home-shortcuts"><a href="#growth"><Icon name="tag" size={20}/> روّج لنشاطك</a><a href="#account"><Icon name="user" size={20}/> الحساب والإعدادات</a></div>
      </>:null}
    </div>;
  };
}
