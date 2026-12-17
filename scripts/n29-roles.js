'use strict';
// Role-specific presentation separation. Server-side membership and RLS remain authoritative.
(()=>{
 const role=document.body.dataset.appRole||'resident', entry={resident:'home',business:'mine',control:'admin-center'}, label={resident:'النرجس',business:'النرجس بيزنس',control:'إدارة النرجس'};
 const merchant=new Set(['mine','business','edit','manage','item','business-life','merchant05','merchant-inbox','catalog-tools','verification-details','loyalty-member-search','program','photo','preview-business','rating-feedback','growth']);
 const admin=new Set(['ads-admin','growth-admin','broadcast-admin','admin-center','moderate','photo-review','listing-photo-review','request-admin','admin-accounts','account-history','audit-log','taxonomy','exact-review','admin','review-items','review-community','review05','ratings-admin','admin-businesses-control','admin-control-audit','admin-sections']);
 const shared=new Set(['account','notices','account-requests','account-export']);
 const obsoleteAuth=new Set(['recover','reset-password','auth-return']);
 const merchantShared=new Set(['decisions','my-appeals','post']);
 const pageOf=h=>String(h).replace(/^#/,'').split('/')[0];
 function destination(p){if(merchant.has(p))return 'business';if(admin.has(p))return 'control';return 'resident'}
 function permits(p,h=''){if(obsoleteAuth.has(p))return !nargisNamedHost(location.hostname);if(shared.has(p))return true;if(p==='photo')return h.split('/')[1]==='post'?role==='resident':role==='business';if(role==='business'&&p==='category')return ['requests','urgent'].includes(h.split('/')[1]);if(role==='business'&&merchantShared.has(p))return true;return destination(p)===role}
 function chrome(){document.title=label[role];}
 function decorate(){
  for(const a of main.querySelectorAll('a[href^="#"]')){
   const h=a.getAttribute('href'),p=pageOf(h);if(p==='home'&&role!=='resident')a.href='#'+entry[role];
   else if(!permits(p,h))a.hidden=true;
  }
  if(role==='control'&&pageOf(location.hash)==='account'&&main.querySelector('#profile-form')&&!main.querySelector('#owner-invite29')){
   const panel=document.createElement('section');panel.className='panel v5-admin-access';panel.id='owner-invite29';
   main.append(panel);
   panel.innerHTML='<h2>صلاحيات الإدارة</h2><p role="status">جاري التحقق من صلاحيتك…</p>';
   const show=async()=>{
    const state=await api.rpc('v5_admin_access_status',{});
    if(!panel.isConnected)return;
    const stateLabels={none:'يمكنك تقديم طلب صلاحية إدارة.',pending:'طلبك قيد المراجعة لدى المالك.',rejected:'لم تتم الموافقة على طلبك.',revoked:'تم سحب صلاحية الإدارة.',admin:'أنت مدير محتوى.',super_admin:'أنت المالك والسوبر أدمن.',owner_invited:'دعوة المالك متاحة لحسابك.',unverified:'استخدم حساب Google مؤكدًا وغير موقوف.'};
    panel.innerHTML='<h2>صلاحيات الإدارة</h2><p role="status"></p><div class="v5-access-actions"></div>';
    const message=panel.querySelector('[role=status]'),actions=panel.querySelector('.v5-access-actions');
    message.textContent=stateLabels[state]||'تعذر التحقق من الصلاحية.';
    function button(text,handler,cls='btn'){
     const b=document.createElement('button');b.type='button';b.className=cls;b.textContent=text;
     b.onclick=async()=>{b.disabled=true;try{await handler()}catch{message.textContent='تعذر تنفيذ العملية. حاول مرة أخرى.'}finally{b.disabled=false}};actions.append(b);return b;
    }
    if(state==='owner_invited')button('تفعيل صلاحية المالك',async()=>{if(await api.rpc('claim_first_admin',{})!==true)throw Error();window.nargisSuccessV51?.('تم تفعيل صلاحية المالك');route()});
    if(['none','rejected','revoked'].includes(state))button('طلب صلاحية إدارة',async()=>{const result=await api.rpc('v5_request_admin',{});if(result==='pending')window.nargisSuccessV51?.('طلب الإدارة قيد المراجعة');await show()});
    if(state!=='super_admin')return;
    const list=document.createElement('div');list.className='v5-admin-requests';panel.append(list);
    const load=async(offset=0)=>{
     const rows=await api.rpc('v5_admin_access_list',{p_offset:offset});
     if(!list.isConnected)return;
     if(!Array.isArray(rows))throw Error();
     list.replaceChildren();
     const h=document.createElement('h3');h.textContent='طلبات وصلاحيات المديرين';list.append(h);
     if(!rows.length){const p=document.createElement('p');p.textContent='لا توجد طلبات في هذه الصفحة.';list.append(p)}
     for(const row of rows){
      const card=document.createElement('article');card.className='v5-admin-request';
      const title=document.createElement('strong');title.textContent=row.display_name||'حساب إدارة';
      const email=document.createElement('p');email.textContent=row.email||'';email.dir='ltr';
      const status=document.createElement('p');status.textContent=({pending:'قيد المراجعة',approved:'مدير مفعل',rejected:'مرفوض',revoked:'مسحوبة الصلاحية'})[row.state]||'غير معروف';
      card.append(title,email,status);
      if(['pending','approved'].includes(row.state)){
       const reason=document.createElement('textarea');reason.placeholder='سبب الرفض أو سحب الصلاحية (5 أحرف على الأقل)';reason.setAttribute('aria-label','سبب القرار');reason.maxLength=500;card.append(reason);
       const decision=document.createElement('div');decision.className='actions';card.append(decision);
       for(const action of row.state==='pending'?['approve','reject']:['revoke']){
        const btn=document.createElement('button');btn.type='button';btn.className='btn secondary';btn.dataset.v5Decision=action;
        btn.textContent=({approve:'موافقة',reject:'رفض',revoke:'سحب صلاحية الإدارة'})[action];
        btn.onclick=async()=>{if(action!=='approve'&&reason.value.trim().length<5){message.textContent='اكتب سبب القرار أولًا.';reason.focus();return}
         for(const x of decision.querySelectorAll('button'))x.disabled=true;
         try{const ok=await api.rpc('v5_decide_admin',{p_user:row.user_id,p_action:action,p_reason:reason.value.trim()||null,p_revision:row.revision});if(ok!==true){message.textContent='تغير الطلب؛ تم تحديث القائمة.'}else {message.textContent='تم حفظ القرار.';window.nargisSuccessV51?.('تم حفظ القرار');}await load(offset)}
         catch{message.textContent='تعذر حفظ القرار.'}finally{for(const x of decision.querySelectorAll('button'))x.disabled=false}
        };decision.append(btn);
       }
      }
      list.append(card);
     }
     const paging=document.createElement('div');paging.className='actions';list.append(paging);
     for(const [label,target] of [[offset>0?'السابق':'',Math.max(0,offset-100)],[rows.length===100?'التالي':'',offset+100]]){
      if(!label)continue;const btn=document.createElement('button');btn.type='button';btn.className='btn secondary';btn.textContent=label;btn.onclick=()=>load(target).catch(()=>{message.textContent='تعذر تحميل الصفحة.'});paging.append(btn);
     }
    };
    await load();
   };
   show().catch(()=>{if(panel.isConnected)panel.querySelector('[role=status]').textContent='تعذر التحقق من صلاحية الإدارة. أعد فتح الحساب.'});
  }
  document.title=label[role];
 }
 // Dedicated review surface; the database checks actual admin membership and revision.
 async function listingPhotoReviewV5(v,raw='0',filter='approved'){
  if(!await needAdmin(v)||!current(v))return;
  const page=page12(raw);
  if(!['approved','suspended'].includes(filter))return fail(v);
  const rows=await api.rest('listing_photos_v5',{select:'id,catalog_id,offer_id,image_b64,status,review_reason,review_revision',status:'eq.'+filter,order:'id.asc',limit:'9',offset:String(page*8)});
  const labels=await Promise.all(rows.slice(0,8).map(async row=>{
   try{const offer=!!row.offer_id;const [p]=await api.rest(offer?'offers':'catalog_items',{select:offer?'title':'name',id:'eq.'+(row.offer_id||row.catalog_id),limit:'1'});return p?.title||p?.name||'عنصر غير متاح'}catch{return 'عنصر غير متاح'}
  }));
  const base='listing-photo-review/';
  if(!setView(v,`<a class="back" href="#admin-center">‹ الإدارة</a><h1>صور المنتجات والعروض</h1><p class="notice">رقابة بعد النشر؛ أوقف الصورة المخالفة دون إيقاف المنتج بالكامل.</p><div class="chips">${['approved','suspended'].map(state=>`<a class="chip" href="#${base}0/${state}" ${state===filter?'aria-current="page"':''}>${state==='approved'?'منشورة':'موقوفة'}</a>`).join('')}</div>${rows.slice(0,8).map((row,i)=>`<article class="panel"><h2>${esc(labels[i])}</h2><p>${row.offer_id?'صورة عرض':'صورة منتج'}</p><div class="activity-cover" data-v5-photo="${esc(row.id)}"></div>${reasonField14(row.review_reason)}<button class="btn secondary" data-v5-photo-decision="${esc(row.id)}" data-state="${filter==='approved'?'suspended':'approved'}">${filter==='approved'?'إيقاف الصورة':'إعادة نشر الصورة'}</button><p role="status"></p></article>`).join('')||empty('لا توجد صور في هذه الحالة','') }<div class="actions">${page?`<a class="btn secondary" href="#${base}${page-1}/${filter}">السابق</a>`:''}${rows.length>8?`<a class="btn secondary" href="#${base}${page+1}/${filter}">التالي</a>`:''}</div>`))return;
  for(const el of main.querySelectorAll('[data-v5-photo]')){const row=rows.find(x=>x.id===el.dataset.v5Photo);if(row)showPhoto(el,row.image_b64)}
  for(const btn of main.querySelectorAll('[data-v5-photo-decision]'))btn.onclick=async()=>{
   const box=btn.closest('article'),row=rows.find(x=>x.id===btn.dataset.v5PhotoDecision);
   if(!row)return;btn.disabled=true;
   try{const next=btn.dataset.state,reason=reviewReason14(box,next);const saved=await api.rest('listing_photos_v5',{id:'eq.'+row.id,status:'eq.'+row.status,review_revision:'eq.'+row.review_revision},{method:'PATCH',body:{status:next,review_reason:reason},prefer:'return=representation'});if(!saved?.length)throw Error();window.nargisSuccessV51?.('تم حفظ قرار الصورة');if(current(v))route()}
   catch(e){if(current(v))box.querySelector('[role=status]').textContent=e.message?.startsWith('اذكر')?e.message:'تعذر حفظ القرار. حدّث القائمة.';btn.disabled=false}
  };
 }
 const previous=route;
 route=function(){
  const h=location.hash,p=pageOf(h);
  if(nargisNamedHost(location.hostname)&&obsoleteAuth.has(p)){api.cancelRecovery();location.hash='#account';return}
  if(!p||(p==='home'&&role!=='resident')){history.replaceState(null,'',location.pathname+location.search+'#'+entry[role]);}
  else if(!permits(p,h)){location.hash='#'+entry[role];return}
  if(window.nargisReactOwnsRoute?.()){++viewVersion;main.hidden=true;if(main.childNodes.length)main.replaceChildren();return;}
  main.hidden=false;if(p==='listing-photo-review'){const [,raw='0',filter='approved']=h.slice(1).split('/');const v=++viewVersion;main.innerHTML='<p role="status">جاري التحميل…</p>';listingPhotoReviewV5(v,raw,filter).catch(()=>fail(v));return}previous();decorate();
 };
 chrome();
 let decorateFrame=0;
 function scheduleDecorate(){if(decorateFrame)return;decorateFrame=requestAnimationFrame(()=>{decorateFrame=0;decorate()})}
 new MutationObserver(scheduleDecorate).observe(main,{childList:true,subtree:true});
 route();
})();
