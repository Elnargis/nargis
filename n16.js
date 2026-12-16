'use strict';
// Shared navigation and post lifecycle over the canonical N16 development schema.
function postExpired16(p,now=Date.now()){return Number.isFinite(Date.parse(p.expires_at))&&Date.parse(p.expires_at)<=now;}
function postLifetime16(kind){return ({urgent_service:'يوم واحد',request:'7 أيام',news:'14 يومًا',lost:'30 يومًا',found:'30 يومًا',used:'30 يومًا',job:'30 يومًا',initiative:'30 يومًا'})[kind]||'7 أيام';}
function postActions16(p){
 if(p.status==='suspended')return '<p class="muted">راجع قرار الإيقاف قبل إعادة النشر.</p>';
 const id=esc(p.id);
 if(p.closed||postExpired16(p))return `<div class="actions"><button class="btn" data-post-life16="renew" data-id="${id}">تجديد وإرسال للمراجعة</button></div>`;
 return `<div class="actions"><a class="btn secondary" href="#photo/post/${id}">الصورة</a><a class="btn secondary" href="#edit-post/${id}">تعديل</a><button class="btn secondary" data-post-life16="close" data-id="${id}">إغلاق</button></div><small class="muted">الصلاحية حتى ${esc(new Date(p.expires_at).toLocaleDateString('ar-EG'))}</small>`;
}
function bindPostLifecycle16(v,rows){main.querySelectorAll('[data-post-life16]').forEach(btn=>btn.onclick=async()=>{
 const row=rows.find(p=>p.id===btn.dataset.id),action=btn.dataset.postLife16;
 if(!row||!validId(row.id)||!Number.isSafeInteger(row.review_revision)||!['close','renew'].includes(action))return;
 if(!confirm(action==='close'?'إغلاق المنشور وإخفاؤه؟ لن تُحذف الردود.':'تجديد المنشور وإرساله للمراجعة مرة أخرى؟'))return;
 btn.disabled=true;try{if(await api.rpc('change_post_lifecycle',{p_post:row.id,p_action:action,p_revision:row.review_revision})!==true)throw Error();window.nargisSuccessV51?.('تم تحديث حالة المنشور');if(current(v))route();}catch{if(current(v))status('post-life-status16','تعذر تغيير الحالة. حدّث الصفحة وراجع حالة المنشور.');btn.disabled=false;}
 });}
function pageLinks16(previous,next,number,label){return `<div class="page-tools16" aria-label="${esc(label)}"><span class="muted">${esc(label)} · صفحة ${number+1}</span><div class="actions">${previous?`<a class="btn secondary" href="${esc(previous)}">السابق</a>`:''}${next?`<a class="btn secondary" href="${esc(next)}">التالي</a>`:''}</div></div>`;}
function postPager16(p,filter,more){return pageLinks16(p?'#my-posts/'+(p-1)+'/'+filter:'',more?'#my-posts/'+(p+1)+'/'+filter:'',p,'المنشورات');}
function postDetailPager16(id,r,s,more,mode){const p=mode==='replies'?r:s,link=n=>'#post/'+id+'/'+(mode==='replies'?n:r)+'/'+(mode==='shops'?n:s);return pageLinks16(p?link(p-1):'',more?link(p+1):'',p,mode==='replies'?'الردود':'أنشطتي المتاحة');}
function merchantPager16(id,m,g,more,mode){const p=mode==='members'?m:g,link=n=>'#merchant05/'+id+'/'+(mode==='members'?n:m)+'/'+(mode==='groups'?n:g);return pageLinks16(p?link(p-1):'',more?link(p+1):'',p,mode==='members'?'كروت الولاء':'الحملات');}
async function memberSearch16(v,id){
 if(!validId(id))return fail(v);const u=await needUser(v);if(!u)return;
 const [b]=await api.rest('businesses',{select:'id,name,status,paused',id:'eq.'+id,owner_id:'eq.'+u.id,deleted_at:'is.null'});if(!b||b.status!=='approved')return setView(v,empty('النشاط غير متاح','راجع حالة النشاط.'));
 const [p]=await api.rest('loyalty_programs',{select:'id,reward,target,status',business_id:'eq.'+id});if(!p)return setView(v,empty('لا يوجد برنامج ولاء','أنشئ برنامجًا من أدوات التاجر.')+`<a class="btn" href="#merchant05/${id}">أدوات التاجر</a>`);
 if(!setView(v,`<a class="back" href="#merchant05/${id}">‹ أدوات التاجر</a><h1>بحث عن كارت ولاء</h1><p class="muted">${esc(b.name)} · أدخل رقم الكارت الكامل الذي يقدمه العميل. لا يتم البحث ببياناته الشخصية.</p><form class="panel" id="member-search16"><label class="field">رقم الكارت<input name="card" dir="ltr" autocomplete="off" maxlength="36" required></label><button class="btn">بحث</button></form><div id="member-result16" aria-live="polite"></div>`))return;
 const f=main.querySelector('#member-search16'),out=main.querySelector('#member-result16');let seq=0;f.onsubmit=async e=>{e.preventDefault();const card=f.elements.card.value.trim().toLowerCase(),n=++seq;if(!validId(card)){out.textContent='راجع رقم الكارت.';return;}out.textContent='جاري البحث…';try{const [m]=await api.rest('loyalty_members',{select:'id,balance',id:'eq.'+card,program_id:'eq.'+p.id});if(!current(v)||n!==seq)return;if(!m){out.textContent='لا يوجد كارت مطابق في هذا البرنامج.';return;}out.innerHTML=`<article class="panel"><h2>كارت الولاء</h2><p>الرصيد: ${esc(m.balance)} / ${esc(p.target)}</p><small dir="ltr">${esc(m.id)}</small>${p.status==='approved'?`<div class="actions">${action05('stamp',m.id,'إضافة ختم')}${m.balance>=p.target?action05('redeem',m.id,'استلام المكافأة'):''}</div>`:'<p class="notice">العمليات غير متاحة في الحالة الحالية.</p>'}</article>`;bindActions05();}catch{if(current(v)&&n===seq)out.textContent='تعذر البحث. حاول مرة أخرى.';}};
}
// One source of truth for nav selection across existing route layers. No new authentication bypass.
const navSections16={home:'home',explore:'explore',category:'explore',directory:'explore',specialty:'explore',search:'explore',discover:'explore',store:'explore','demo-store':'explore','urgent-now':'explore',compare:'explore',community:'explore',post:'explore',groups:'explore',publish:'publish','new-post':'publish','preview-business':'publish',business:'publish',favorites:'favorites'};
function activeNav16(){const k=(location.hash.slice(1)||'home').split('/')[0],section=navSections16[k]||'account';document.querySelectorAll('#nav a').forEach(a=>{if(a.hash==='#'+section)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});}
const titles16={home:'الرئيسية',explore:'استكشف',publish:'انشر',favorites:'المفضلة',account:'حسابي','admin-center':'الإدارة',community:'جيران النرجس',store:'النشاط',post:'المنشور','my-posts':'منشوراتي',manage:'إدارة النشاط',merchant05:'أدوات التاجر',notices:'الإشعارات'};
function pageTitle16(){const k=(location.hash.slice(1)||'home').split('/')[0];document.title=(titles16[k]||'النرجس')+' | النرجس';}
const beforeSetView16=setView;setView=function(v,html){const ok=beforeSetView16(v,html);if(ok){activeNav16();pageTitle16();}return ok;};
const route15=route;route=function(){const [k,id='']=(location.hash.slice(1)||'home').split('/');if(k==='loyalty-member-search'){
 if(validIntent13(location.hash)&&!api.hasSession()){storage.set('nargis-auth-intent13',location.hash);location.hash='account';return;}
 const v=++viewVersion;main.innerHTML='<p role="status">جاري التحميل…</p>';memberSearch16(v,id).catch(()=>fail(v));
 }else route15();activeNav16();pageTitle16();};
document.querySelector('#skip16')?.addEventListener('click',()=>main.focus());
// Final presentation layer starts the router once after all scripts load.
