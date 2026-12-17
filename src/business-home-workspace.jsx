export function createBusinessHome(shared) {
  const {useRoleHomeFeed,Icon,ContentSkeleton,ApprovedBusinessPhoto,businessState}=shared;
  return function BusinessHome({active,ready}) {
    const {feed,retry}=useRoleHomeFeed('business',active,ready);
    if(!active)return null;
    const login=<section className="role-home-message"><b>{feed.state==='unauthorized'?'الحساب غير مخوّل للإدارة':'سجّل الدخول للمتابعة'}</b><p>{feed.state==='unauthorized'?'قدّم طلب صلاحية الإدارة من حسابك؛ يراجع المالك الطلب.':'استخدم حسابك للوصول إلى بياناتك المحفوظة.'}</p><a className="btn" href="#account">{feed.state==='unauthorized'?'طلب صلاحية الإدارة':'تسجيل الدخول'}</a></section>;
    const businesses=feed.businesses||[];
    const approved=businesses.filter(b=>b.status==='approved'&&!b.deletedAt&&!b.paused).length;
    const pending=businesses.filter(b=>b.status==='pending'&&!b.deletedAt).length;
    const needsAttention=businesses.filter(b=>!b.deletedAt&&(b.status==='rejected'||b.paused)).length;
    const [businessFilter,setBusinessFilter]=useState('all');
    const filters=[
      {id:'all',label:'الكل',count:businesses.length},
      {id:'approved',label:'منشورة',count:approved},
      {id:'pending',label:'قيد المراجعة',count:pending},
      {id:'rejected',label:'تحتاج تعديل',count:businesses.filter(b=>b.status==='rejected'&&!b.deletedAt).length},
      {id:'paused',label:'متوقفة مؤقتًا',count:businesses.filter(b=>b.paused&&!b.deletedAt).length},
      {id:'deleted',label:'محذوفة',count:businesses.filter(b=>Boolean(b.deletedAt)).length},
      {id:'other',label:'حالات أخرى',count:businesses.filter(b=>!b.deletedAt&&!b.paused&&!['approved','pending','rejected'].includes(b.status)).length}
    ];
    const filteredBusinesses=businessFilter==='all'?businesses:businesses.filter(b=>{
      if(businessFilter==='deleted')return Boolean(b.deletedAt);
      if(b.deletedAt)return false;
      if(businessFilter==='paused')return Boolean(b.paused);
      if(businessFilter==='other')return !b.paused&&!['approved','pending','rejected'].includes(b.status);
      return businessFilter==='approved'?b.status==='approved'&&!b.paused:b.status===businessFilter;
    });
    return <div className="role-home business-home">
      <header className="merchant-page-heading">
        <div><small className="merchant-eyebrow">مساحة صاحب النشاط</small><h1>لوحة نشاطك</h1><p>إدارة نشاطك ومتابعة أنشطتك وحالتها من مكان واحد.</p></div>
        <a href="#business/new">إضافة نشاط</a>
      </header>
      {feed.state==='loading'?<div className="ux-owned-skeletons" role="status" aria-label="جاري تحميل البيانات">{[0,1,2].map(i=><ContentSkeleton key={i} kind="owned"/>)}</div>:null}
      {feed.state==='error'?<section className="role-home-message" role="status"><b>تعذر تحميل البيانات</b><p>{feed.message||'تحقق من الاتصال وحاول مرة أخرى.'}</p><button className="btn secondary" type="button" onClick={retry}>إعادة المحاولة</button></section>:null}
      {feed.state==='signed-out'||feed.state==='unauthorized'?login:null}
      {feed.state==='profile-required'?<section className="role-home-message"><b>كمّل بياناتك للبدء</b><p>سجّل اسمك ورقم تليفونك أولًا، ثم أضف نشاطك.</p><a className="btn" href="#account">استكمال البيانات</a></section>:null}
      {feed.state==='ready'?<>
        <section className="merchant-stats" aria-label="ملخص أنشطتك">
          <article className="merchant-stat"><span className="merchant-stat-icon"><Icon name="shop" size={19}/></span><span className="merchant-stat-copy"><strong>{businesses.length.toLocaleString('ar-EG')}</strong><small>إجمالي الأنشطة</small></span></article>
          <article className="merchant-stat"><span className="merchant-stat-icon"><Icon name="check" size={19}/></span><span className="merchant-stat-copy"><strong>{approved.toLocaleString('ar-EG')}</strong><small>أنشطة منشورة</small></span></article>
          <article className="merchant-stat"><span className="merchant-stat-icon"><Icon name="clipboard-list" size={19}/></span><span className="merchant-stat-copy"><strong>{pending.toLocaleString('ar-EG')}</strong><small>قيد المراجعة</small></span></article>
          <article className="merchant-stat"><span className="merchant-stat-icon"><Icon name="alert-circle" size={19}/></span><span className="merchant-stat-copy"><strong>{needsAttention.toLocaleString('ar-EG')}</strong><small>تحتاج متابعة</small></span></article>
        </section>
        <div className="merchant-section-heading"><div><h2>أنشطتك</h2><p>بيانات وحالات الأنشطة المسجلة على حسابك.</p></div></div>
        {businesses.length?<>
          <div className="merchant-business-filters" role="group" aria-label="تصفية الأنشطة حسب الحالة">{filters.filter(filter=>filter.id==='all'||filter.count>0).map(filter=><button type="button" key={filter.id} className="merchant-filter-chip" aria-pressed={businessFilter===filter.id} onClick={()=>setBusinessFilter(filter.id)}>{filter.label}<span>{filter.count.toLocaleString('ar-EG')}</span></button>)}</div>
          {filteredBusinesses.length?<div className="owned-businesses">{filteredBusinesses.map((b,i)=><article className="owned-business" key={b.id}>
          <ApprovedBusinessPhoto businessId={b.id} index={i} className="owned-business-photo"/>
          <div className="owned-business-copy"><small>{b.area} · {b.category}</small><b>{b.name}</b><span className={`business-state state-${b.deletedAt?'deleted':b.status}`}>{b.deletedAt?'محذوف من دليل السكان':businessState[b.status]||'الحالة قيد التحقق'}{!b.deletedAt&&b.paused?' · متوقف مؤقتًا':''}</span></div>
          <a className="owned-business-action" href={`#manage/${encodeURIComponent(b.id)}`}>إدارة</a>
          {b.status==='approved'&&!b.deletedAt?<a className="owned-business-quality" href={`#rating-feedback/${encodeURIComponent(b.id)}`}>التقييمات والجودة</a>:null}
          {b.status==='rejected'&&!b.deletedAt?<a className="owned-business-edit" href={`#edit/${encodeURIComponent(b.id)}`}>تعديل وإعادة التقديم</a>:null}
        </article>)}</div>:<section className="role-home-message merchant-filter-empty" role="status"><b>مفيش أنشطة بالحالة دي</b><p>جرّب حالة تانية أو اعرض كل أنشطتك.</p><button type="button" className="btn secondary" onClick={()=>setBusinessFilter('all')}>عرض كل الأنشطة</button></section>}
        </>:<section className="role-home-message"><b>لسه ما أضفتش نشاطًا</b><p>أضف محلًا أو خدمة أو مشروعًا منزليًا لبدء المراجعة.</p><a className="btn" href="#business/new">إضافة أول نشاط</a></section>}
        <div className="role-home-shortcuts"><a href="#growth"><Icon name="chart-line" size={18}/> روّج لنشاطك</a><a href="#account"><Icon name="user" size={18}/> الحساب والإعدادات</a><a href="#notices"><Icon name="bell" size={18}/> الإشعارات</a></div>
      </>:null}
    </div>;
  };
}
