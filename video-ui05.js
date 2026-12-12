'use strict';
// UI05: presentation layer only. Original renderers, forms and access checks stay authoritative.
const ui05Public=new Set(['home','directory-ui','offers-ui','maintenance-ui','store','demo-store','more']);
const ui05Groups={
 account:['account','favorites','notices','activity','my-posts','my-reports','my-groups','loyalty','decisions','my-appeals','account-requests','account-export','recover','reset-password','auth-return'],
 merchant:['mine','business','edit','manage','item','business-life','merchant05','merchant-inbox','catalog-tools','verification-details','loyalty-member-search','loyalty-history','program','photo','preview-business'],
 admin:['admin-center','moderate','photo-review','request-admin','admin-accounts','account-history','audit-log','taxonomy','exact-review','admin','review-items','review-community','review05'],
 community:['community','post','new-post','edit-post','publish','report','groups','compare','urgent-now','discover','search','explore','directory','specialty','category']
};
const ui05Labels={account:'حسابك ومساحتك',merchant:'مساحة صاحب النشاط',admin:'المراجعة والإشراف',community:'من قلب النرجس'};
const ui05Titles={account:'حسابي',mine:'أنشطتي',manage:'إدارة النشاط','business-life':'إعدادات النشاط',merchant05:'أدوات النشاط','merchant-inbox':'ردود النشاط','catalog-tools':'المنتجات والخدمات','verification-details':'التوثيق','admin-center':'لوحة الإدارة',moderate:'المراجعة','admin-accounts':'إدارة الحسابات','account-history':'سجل القرارات',taxonomy:'التصنيفات','audit-log':'سجل المراجعات','photo-review':'مراجعة الصور','request-admin':'طلبات المراجعة','exact-review':'مراجعة المحتوى','account-requests':'الخصوصية وإدارة الحساب','account-export':'تنزيل بياناتي',decisions:'قرارات المراجعة','my-appeals':'اعتراضاتي','my-posts':'منشوراتي','my-reports':'بلاغاتي',notices:'الإشعارات',favorites:'المفضلة',loyalty:'كروت الولاء','my-groups':'مشاركاتي',activity:'متابعة النشاط',recover:'استعادة الحساب','reset-password':'تعيين كلمة مرور',business:'أضف نشاطك',edit:'تعديل النشاط',publish:'انشر في النرجس',groups:'الشراء الجماعي',compare:'أوفر فين؟'};
const ui05AccountIcons={mine:'shop','my-posts':'news',activity:'compass',business:'plus',notices:'bell',favorites:'bookmark',loyalty:'tag','my-groups':'shop','my-reports':'qa',decisions:'directory','my-appeals':'qa','account-requests':'user','admin-center':'menu'};
function ui05Route(){const [p,k='']=(location.hash.slice(1)||'home').split('/');if(ui05Public.has(p)||(p==='category'&&k==='offers'))return {p,group:''};for(const [group,keys] of Object.entries(ui05Groups))if(keys.includes(p))return {p,group};return {p,group:''};}
function ui05Mark(){const {p,group}=ui05Route();if(group){main.dataset.ui05=group;main.dataset.ui05Page=p;document.body.dataset.ui05=group;if(ui05Titles[p])document.title=ui05Titles[p]+' | النرجس';}else{delete main.dataset.ui05;delete main.dataset.ui05Page;delete document.body.dataset.ui05;}}
function ui05Decorate(){ui05Mark();const {p,group}=ui05Route();if(!group||main.querySelector('.video-auth-sheet[open]'))return;
 const h=main.querySelector('h1');if(!h)return; // do not decorate permission errors/loading as authenticated screens
 if(!h.dataset.ui05Heading){h.dataset.ui05Heading='true';const eyebrow=document.createElement('div');eyebrow.className='video-kicker ui05-kicker';eyebrow.textContent=ui05Labels[group];h.before(eyebrow);
  if(!main.querySelector('a.back')&&['account','mine','admin-center','my-posts','my-reports','my-groups','loyalty','notices','favorites','activity','publish','groups','compare','urgent-now'].includes(p)){
   const back=document.createElement('a');back.className='back ui05-back';back.href=['account','publish','groups','compare','urgent-now'].includes(p)?'#home':'#account';back.innerHTML=refIcon('arrow',17)+(back.hash==='#home'?' اكتشف':' حسابي');eyebrow.before(back);
  }
 }
 if(p==='account'&&main.querySelector('#profile-form')){main.querySelector('#profile-form').closest('.panel')?.classList.add('ui05-account-profile');for(const a of main.querySelectorAll('.account-links16>a')){if(a.dataset.ui05Icon)continue;a.dataset.ui05Icon='true';const key=a.hash.slice(1).split('/')[0];const icon=document.createElement('span');icon.className='ui05-link-icon';icon.setAttribute('aria-hidden','true');icon.innerHTML=refIcon(ui05AccountIcons[key]||'chevron',20);a.prepend(icon);}}
 if(p==='merchant05'){for(const grid of main.querySelectorAll('section.panel > .feature-grid'))if(grid.querySelector(':scope > div > strong'))grid.classList.add('ui05-metrics');}
 const biz=main.querySelector('#biz-form');if(biz&&!biz.dataset.ui05Sections){biz.dataset.ui05Sections='true';for(const [name,label] of [['name','بيانات النشاط'],['public_location','مكان ومواعيد النشاط'],['public_phone','التواصل والموافقة']]){const field=biz.elements.namedItem(name)?.closest('label');if(field){const title=document.createElement('h2');title.className='ui05-form-section';title.textContent=label;field.before(title);}}}
}
const ui05BeforeView=setView,ui05BeforeRoute=route;
setView=function(v,html){const ok=ui05BeforeView(v,html);if(ok)ui05Decorate();return ok;};
route=function(){ui05Mark();ui05BeforeRoute();ui05Decorate();};
// All routes, navigation and presentation layers are ready.
if(!window.nargisReactShell)route();
