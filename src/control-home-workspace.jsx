export function createControlHome(shared) {
  const {useRoleHomeFeed,applications,referenceArt,Icon,ContentSkeleton,controlLinks}=shared;
  return function ControlHome({active,ready}) {
    const {feed,retry}=useRoleHomeFeed('control',active,ready);
    if(!active)return null;
    const branding=applications.control;
    const login=<section className="role-home-message"><b>{feed.state==='unauthorized'?'الحساب غير مخوّل للإدارة':'سجّل الدخول للمتابعة'}</b><p>{feed.state==='unauthorized'?'قدّم طلب صلاحية الإدارة من حسابك؛ يراجع المالك الطلب.':'استخدم حسابك للوصول إلى بياناتك المحفوظة.'}</p><a className="btn" href="#account">{feed.state==='unauthorized'?'طلب صلاحية الإدارة':'تسجيل الدخول'}</a></section>;
    const shortcutGroups=[
      {title:'إدارة الحسابات والأنشطة',items:[
        ['#admin-accounts/0','إدارة الحسابات','user'],
        ['#admin-businesses-control/0','التحكم في الأنشطة','briefcase'],
        ['#taxonomy','التصنيفات والتخصصات','list'],
        ['#admin-sections','إدارة أقسام التطبيق','settings']
      ]},
      {title:'جودة المحتوى',items:[
        ['#ratings-admin','تقييمات الأنشطة','star'],
        ['#listing-photo-review/0/approved','صور المنتجات والعروض','image']
      ]},
      {title:'الإعلانات والتواصل',items:[
        ['#ads-admin','إدارة الإعلانات','megaphone'],
        ['#growth-admin','طلبات الإعلانات والباقات','chart-line'],
        ['#broadcast-admin','إرسال الإشعارات','bell']
      ]},
      {title:'المتابعة والحساب',items:[
        ['#admin-control-audit/0','سجل قرارات التحكم','clipboard-list'],
        ['#admin-security','أمان حسابات الإدارة','shield-check'],
        ['#account','الحساب والإعدادات','settings']
      ]}
    ];
    return <div className="role-home control-home">
      <section className="role-home-hero"><div className="role-home-brand"><img src={referenceArt+"control-symbol.webp"} alt="" width="48" height="48"/><span><small>{branding.name}</small><b>{branding.tagline}</b></span></div><span className="role-home-kicker">مركز الإشراف</span><h1>لوحة المراجعة</h1><p>راقب المحتوى المنشور والبلاغات واعتماد الأنشطة الجديدة من مكان واحد.</p></section>
      {feed.state==='loading'?<div className="ux-queue-skeletons" role="status" aria-label="جاري تحميل البيانات">{[0,1,2].map(i=><ContentSkeleton key={i} kind="queue"/>)}</div>:null}
      {feed.state==='error'?<section className="role-home-message" role="status"><b>تعذر تحميل البيانات</b><p>تحقق من الاتصال وحاول مرة أخرى.</p><button className="btn secondary" type="button" onClick={retry}>إعادة المحاولة</button></section>:null}
      {feed.state==='signed-out'||feed.state==='unauthorized'?login:null}
      {feed.state==='ready'?<>
        <section className="control-live-total"><b>{new Intl.NumberFormat('ar-EG').format(feed.total||0)}</b><span>عنصر ينتظر المراجعة حسب قوائم الإدارة</span></section>
        <div className="role-home-section-title"><div><small>أعداد فعلية من قاعدة البيانات</small><h2>مراجعة وإشراف</h2></div><a href="#audit-log">سجل القرارات</a></div>
        <div className="control-queue-grid">{controlLinks.map(([href,label,icon,keys],i)=>{const count=keys.reduce((sum,key)=>sum+Number(feed.queue?.[key]||0),0);return <a href={href} key={href} className={`control-queue tone-${i%6+1}`}><span className="control-queue-icon"><Icon name={icon} size={22}/></span><b>{label}</b><strong>{new Intl.NumberFormat('ar-EG').format(count)}</strong><small className="control-queue-state">{count?'بانتظار المراجعة':'لا توجد عناصر معلّقة'}</small><span className="control-queue-open">فتح القائمة</span></a>;})}</div>
        <div className="control-shortcut-groups" aria-label="أدوات الإدارة">
          {shortcutGroups.map((group,index)=><section className="control-shortcut-group" key={group.title} aria-labelledby={`control-shortcut-group-${index}`}>
            <h2 id={`control-shortcut-group-${index}`}>{group.title}</h2>
            <div className="role-home-shortcuts control-shortcuts">{group.items.map(([href,label,icon],i)=><a href={href} key={href} className={`control-shortcut tone-${i%6+1}`}><span className="control-shortcut-icon"><Icon name={icon} size={20}/></span><span className="control-shortcut-label">{label}</span></a>)}</div>
          </section>)}
        </div>
      </>:null}
    </div>;
  };
}
