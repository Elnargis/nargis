'use strict';
// N18: super-admin controls. Database functions remain the authorization boundary.
function controlUntil18(value){
 const durations={hour:3600000,day:86400000,week:604800000,month:2592000000};
 return value&&durations[value]?new Date(Date.now()+durations[value]).toISOString():null;
}
function controlDuration18(){
 return '<option value="hour">ساعة واحدة</option><option value="day">24 ساعة</option><option value="week">7 أيام</option><option value="month">30 يومًا</option><option value="forever">حتى إعادة التفعيل يدويًا</option>';
}
function controlPager18(base,page,more){
 return '<div class="actions">'+(page?'<a class="btn secondary" href="#'+base+'/'+(page-1)+'">السابق</a>':'')+(more?'<a class="btn secondary" href="#'+base+'/'+(page+1)+'">التالي</a>':'')+'</div>';
}
async function adminAccountsControl18(v,raw='0',query=''){
 if(!await needAdmin(v))return;
 const page=page12(raw);
 try{query=decodeURIComponent(query).slice(0,254)}catch{query=''}
 const rows=await api.rpc('admin_accounts_control_v2',{p_query:query,p_offset:page*25});
 if(!Array.isArray(rows))throw Error('تعذر تحميل الحسابات');
 const html='<a class="back" href="#admin-center">‹ الإدارة</a><h1>التحكم في الحسابات</h1>'+
 '<form id="account-search18" class="panel"><label class="field">البريد أو الاسم أو معرف الحساب<input name="q" maxlength="254" value="'+esc(query)+'"></label><button class="btn">بحث</button></form>'+
 '<p class="notice">الإيقاف المؤقت ينتهي تلقائيًا. الأرشفة قابلة للاستعادة ولا تحذف حساب Auth نهائيًا أو تمحو محتواه. لا يمكن تعديل حساب المالك أو استهدافه.</p>'+
 rows.slice(0,25).map(r=>{
  const state=r.auth_sync_pending?'مزامنة الحظر والجلسات قيد التنفيذ · الوصول مغلق احتياطيًا':r.is_super_admin?'السوبر أدمن · محمي':r.deleted_at?'مؤرشف':r.suspended?'موقوف':'نشط';
  const until=r.suspended_until?' · حتى '+new Date(r.suspended_until).toLocaleString('ar-EG'):'';
  const controlLocked=r.protected||r.is_super_admin||r.is_admin;
  const suspensionForm=r.deleted_at||controlLocked||r.auth_sync_pending?'':(
   '<form class="account-action18 panel" data-action="suspension" data-user="'+r.user_id+'" data-suspended="'+(!r.suspended)+'" data-revision="'+r.revision+'">'+
   '<label class="field">مدة الإيقاف<select name="duration">'+controlDuration18()+'</select></label>'+
   '<label class="field">سبب القرار<textarea name="reason" minlength="5" maxlength="500" required></textarea></label>'+
   '<button class="btn '+(r.suspended?'secondary':'')+'">'+(r.suspended?'فك الإيقاف':'إيقاف الحساب')+'</button><p role="status"></p></form>');
  const deleteForm=controlLocked||r.auth_sync_pending?'':(
   '<form class="account-action18 panel" data-action="archive" data-user="'+r.user_id+'" data-deleted="'+(!r.deleted_at)+'" data-revision="'+r.revision+'">'+
   '<label class="field">سبب '+(r.deleted_at?'الاستعادة':'الأرشفة')+'<textarea name="reason" minlength="5" maxlength="500" required></textarea></label>'+
   '<button class="btn secondary">'+(r.deleted_at?'استعادة الحساب':'أرشفة الحساب')+'</button><p role="status"></p></form>');
  const roleForm=r.is_super_admin||r.auth_sync_pending?'':(
   '<form class="account-action18 panel" data-action="role" data-user="'+r.user_id+'" data-granted="'+(!r.is_admin)+'">'+
   '<label class="field">سبب '+(r.is_admin?'سحب':'منح')+' صلاحية الإدارة<textarea name="reason" minlength="5" maxlength="500" required></textarea></label>'+
   '<button class="btn secondary" '+(!r.is_admin&&r.deleted_at?'disabled':'')+'>'+(r.is_admin?'سحب صلاحية المدير':'ترقية إلى مدير')+'</button><p role="status"></p></form>');
  const syncForm=r.auth_sync_pending?(
   '<form class="account-action18 panel" data-action="sync" data-user="'+r.user_id+'" data-revision="'+r.revision+'">'+
   '<input type="hidden" name="reason" value="'+esc((r.reason||'استكمال مزامنة الحظر').slice(0,500))+'">'+
   '<p class="notice">تم إغلاق الوصول احتياطيًا. أعد محاولة مزامنة Auth وإلغاء الجلسات قبل إتاحة الحساب.</p>'+
   '<button class="btn">إعادة مزامنة الحظر والجلسات</button><p role="status"></p></form>'):'';
  return '<article class="panel"><h2>'+esc(r.display_name||'حساب بدون اسم')+'</h2><p dir="ltr">'+esc(r.email||'بدون بريد')+'</p><p>'+state+until+(r.is_admin?' · مدير':'')+'</p>'+
   (r.reason?'<p>'+esc(r.reason)+'</p>':'')+
   '<a class="btn secondary" href="#admin-control-audit/0/account/'+r.user_id+'">سجل قرارات الحساب</a>'+
   (controlLocked?'<p class="notice">الحساب محمي من الإيقاف والأرشفة. يمكن سحب صلاحية المدير من الحسابات الإدارية الأخرى فقط.</p>':'')+
   suspensionForm+deleteForm+roleForm+syncForm+'</article>';
 }).join('')||empty('لا توجد حسابات مطابقة','')+
 controlPager18('admin-accounts-control',page,rows.length>25);
 if(!setView(v,html))return;
 main.querySelector('#account-search18').onsubmit=e=>{e.preventDefault();location.hash='admin-accounts/0/'+encodeURIComponent(e.target.elements.q.value.trim());};
 main.querySelectorAll('.account-action18').forEach(form=>form.onsubmit=async e=>{
  e.preventDefault();
  const btn=form.querySelector('button'),status=form.querySelector('[role=status]');
  const reason=form.elements.reason.value.trim(),user=form.dataset.user;
  if(reason.length<5){status.textContent='اكتب سببًا لا يقل عن 5 أحرف.';return;}
  btn.disabled=true;
  try{
   let result;
   if(form.dataset.action==='suspension'){
    const suspended=form.dataset.suspended==='true';
    const duration=form.elements.duration.value;
    const {data,error}=await api.functions.invoke('nargis-superadmin-auth-control',{body:{
     action:suspended?'suspend':'unsuspend',user_id:user,reason,revision:Number(form.dataset.revision),
     suspended_until:suspended&&duration!=='forever'?controlUntil18(duration):null
    }});
    if(error||data?.ok!==true)throw Error('auth sync failed');
    result=true;
   }else if(form.dataset.action==='archive'){
    const {data,error}=await api.functions.invoke('nargis-superadmin-auth-control',{body:{
     action:form.dataset.deleted==='true'?'archive':'restore',user_id:user,reason,revision:Number(form.dataset.revision)
    }});
    if(error||data?.ok!==true)throw Error('auth sync failed');
    result=true;
   }else if(form.dataset.action==='sync'){
    const {data,error}=await api.functions.invoke('nargis-superadmin-auth-control',{body:{
     action:'sync',user_id:user,reason,revision:Number(form.dataset.revision)
    }});
    if(error||data?.ok!==true)throw Error('auth sync failed');
    result=true;
   }else{
    result=await api.rpc('set_admin_role_v1',{p_user:user,p_granted:form.dataset.granted==='true',p_reason:reason});
   }
   if(result!==true)throw Error('stale');
   window.nargisSuccessV51?.('تم حفظ القرار وتسجيله');
   if(current(v))route();
  }catch{
   status.textContent='تعذر تنفيذ القرار. قد تكون بيانات الحساب تغيرت؛ حدّث القائمة وحاول مجددًا.';
   btn.disabled=false;
  }
 });
}
async function adminBusinessesControl18(v,raw='0',query=''){
 if(!await needAdmin(v))return;
 const page=page12(raw);
 try{query=decodeURIComponent(query).slice(0,254)}catch{query=''}
 const rows=await api.rpc('admin_businesses_control_v1',{p_query:query,p_offset:page*25});
 if(!Array.isArray(rows))throw Error('تعذر تحميل الأنشطة');
 const html='<a class="back" href="#admin-center">‹ الإدارة</a><h1>التحكم في الأنشطة</h1>'+
 '<form id="business-search18" class="panel"><label class="field">اسم النشاط أو البريد أو المعرف<input name="q" maxlength="254" value="'+esc(query)+'"></label><button class="btn">بحث</button></form>'+
 '<p class="notice">الإيقاف الإداري منفصل عن حالة اعتماد النشاط. الإيقاف المؤقت ينتهي تلقائيًا، والحذف هنا أرشفة تحفظ البيانات وتسمح بالاستعادة.</p>'+
 rows.slice(0,25).map(r=>{
  const deleted=!!r.deleted_at,paused=!!r.admin_paused&&(!r.admin_paused_until||new Date(r.admin_paused_until).getTime()>Date.now());
  const state=deleted?'مؤرشف':r.status==='approved'?'معتمد':r.status==='pending'?'قيد المراجعة':r.status==='rejected'?'مرفوض':'موقوف بالمراجعة';
  return '<article class="panel"><h2>'+esc(r.name)+'</h2><p>'+esc(r.owner_email||'')+'</p><p>'+state+' · '+(r.paused?'إيقاف صاحب النشاط':paused?'إيقاف إداري':'متاح')+'</p>'+
   (r.admin_paused_until?'<p>انتهاء الإيقاف الإداري: '+esc(new Date(r.admin_paused_until).toLocaleString('ar-EG'))+'</p>':'')+
   (r.admin_pause_reason?'<p>'+esc(r.admin_pause_reason)+'</p>':'')+(r.deleted_reason?'<p>'+esc(r.deleted_reason)+'</p>':'')+
   '<form class="business-action18 panel" data-business="'+r.business_id+'" data-action="'+(deleted?'restore':'pause')+'" data-revision="'+r.review_revision+'">'+
   (!deleted&& !paused?'<label class="field">مدة الإيقاف<select name="duration">'+controlDuration18()+'</select></label>':'')+
   '<label class="field">سبب القرار<textarea name="reason" minlength="5" maxlength="500" required></textarea></label>'+
   '<div class="actions"><button class="btn '+(deleted||paused?'secondary':'')+'">'+(deleted?'استعادة النشاط':paused?'إعادة تشغيل النشاط':'إيقاف النشاط')+'</button>'+
   (!deleted?'<button type="submit" data-action="delete" class="btn secondary">أرشفة النشاط</button>':'')+
   '</div><p role="status"></p></form></article>';
 }).join('')||empty('لا توجد أنشطة مطابقة','')+
 controlPager18('admin-businesses-control',page,rows.length>25);
 if(!setView(v,html))return;
 main.querySelector('#business-search18').onsubmit=e=>{e.preventDefault();location.hash='admin-businesses-control/0/'+encodeURIComponent(e.target.elements.q.value.trim());};
 main.querySelectorAll('.business-action18').forEach(form=>form.onsubmit=async e=>{
  e.preventDefault();
  const btn=e.submitter||form.querySelector('button'),status=form.querySelector('[role=status]'),reason=form.elements.reason.value.trim();
  if(reason.length<5){status.textContent='اكتب سببًا لا يقل عن 5 أحرف.';return;}
  const action=e.submitter?.dataset.action||form.dataset.action;
  const duration=form.elements.duration?.value||'forever';
  btn.disabled=true;
  try{
   const result=await api.rpc('set_business_control_v1',{
    p_business:form.dataset.business,p_action:action,p_reason:reason,
    p_until:action==='pause'&&duration!=='forever'?controlUntil18(duration):null,
    p_revision:Number(form.dataset.revision)
   });
   if(result!==true)throw Error('stale');
   window.nargisSuccessV51?.('تم حفظ قرار النشاط');
   if(current(v))route();
  }catch{
   status.textContent='تعذر حفظ القرار. حدّث القائمة وتحقق من حالة النشاط.';
   btn.disabled=false;
  }
 });
}
async function adminControlAudit18(v,raw='0',type='',id=''){
 if(!await needAdmin(v))return;
 const page=page12(raw),targetType=['account','business','admin_role'].includes(type)?type:null,targetId=validId(id)?id:null;
 const rows=await api.rpc('admin_control_audit_v1',{p_offset:page*50,p_target_type:targetType,p_target_id:targetId});
 if(!Array.isArray(rows))throw Error('تعذر تحميل سجل القرارات');
 const labels={account_suspend:'إيقاف حساب',account_unsuspend:'فك إيقاف حساب',account_auth_suspend:'حظر Auth وإلغاء الجلسات',account_auth_unsuspend:'مزامنة فك حظر Auth',account_auth_archive:'أرشفة مع إلغاء الجلسات',account_auth_restore:'استعادة مع مزامنة Auth',account_auth_sync:'إعادة مزامنة Auth',account_soft_delete:'أرشفة حساب',account_restore:'استعادة حساب',admin_grant:'منح صلاحية مدير',admin_revoke:'سحب صلاحية مدير',admin_request:'طلب صلاحية مدير',admin_reject:'رفض طلب صلاحية مدير',business_pause:'إيقاف نشاط',business_resume:'إعادة تشغيل نشاط',business_soft_delete:'أرشفة نشاط',business_restore:'استعادة نشاط'};
 const html='<a class="back" href="#admin-center">‹ الإدارة</a><h1>سجل التحكم الشامل</h1>'+
 (targetId?'<p class="notice">السجل مفلتر على '+esc(targetType||'العنصر')+' · '+esc(targetId)+'</p>':'')+
 rows.slice(0,50).map(r=>'<article class="panel"><h2>'+esc(labels[r.action]||r.action)+'</h2><p>'+esc(r.actor_email||'مسؤول غير متاح')+' · '+esc(r.target_type)+' · '+esc(r.target_id)+'</p><p>'+esc(r.reason)+'</p><small>'+esc(new Date(r.created_at).toLocaleString('ar-EG'))+'</small><details><summary>تفاصيل الحالة قبل وبعد</summary><pre>'+esc(JSON.stringify({before:r.before_state,after:r.after_state},null,2))+'</pre></details></article>').join('')||empty('لا توجد قرارات مسجلة','')+
 controlPager18('admin-control-audit',page,rows.length>50);
 setView(v,html);
}

async function adminSecurity18(v){
 const u=await api.user();if(!u){if(current(v))location.hash='account';return;}
 const membership=await api.rest('admin_members',{select:'user_id',user_id:'eq.'+u.id,limit:'1'});
 if(!membership.length)return setView(v,empty('غير مصرح','إعداد المصادقة الثنائية متاح لحسابات الإدارة فقط.'));
 let payload=await api.mfaFactors();
 const factors=()=>Array.isArray(payload?.all)?payload.all:[...(Array.isArray(payload?.totp)?payload.totp:[])];
 let verified=factors().filter(f=>f?.factor_type==='totp'&&f.status==='verified');
 let pending=factors().find(f=>f?.factor_type==='totp'&&f.status==='unverified');
 let enrollment=null,challengeId=null,busy=false;
 const render=()=>{
  if(!current(v))return;
  const qr=enrollment?.totp?.qr_code;
  const safeQr=typeof qr==='string'&&/^data:image\/svg\+xml(?:;[^,]*)?,/i.test(qr)?qr:'';
  const secret=enrollment?.totp?.secret;
  const enabled=verified.length>0;
  const body=enabled
   ?'<span class="tag">المصادقة الثنائية مفعّلة</span><p>تم توثيق تطبيق مصادقة لهذا الحساب. سيُطلب الرمز عند فتح أدوات الإدارة، بينما لم يتم فرض مستوى AAL2 على قاعدة البيانات بعد.</p>'
   :pending
    ?'<p class="notice">يوجد تسجيل TOTP غير مكتمل. إذا كنت قد حفظت المفتاح في تطبيق المصادقة، أكمل التحقق. إذا لم تحفظه، يمكنك إزالة التسجيل غير المكتمل والبدء من جديد.</p><button class="btn" id="mfa-challenge18" type="button">متابعة التحقق</button><button class="btn secondary" id="mfa-remove18" type="button">إزالة التسجيل غير المكتمل</button>'
    :'<p>أضف طبقة حماية بتطبيق مصادقة يدعم TOTP مثل Google Authenticator أو Microsoft Authenticator أو 1Password.</p><button class="btn" id="mfa-enroll18" type="button">إعداد المصادقة الثنائية</button>';
  const qrBlock=!enabled&&enrollment?'<section class="panel"><h2>امسح رمز QR</h2>'+(safeQr?'<img alt="رمز إعداد تطبيق المصادقة" width="220" height="220" src="'+esc(safeQr)+'">':'<p class="notice">تعذر عرض رمز QR. استخدم المفتاح اليدوي أدناه.</p>')+(secret?'<label class="field">المفتاح اليدوي<input dir="ltr" readonly value="'+esc(secret)+'"></label>':'')+'<p class="muted">احتفظ بالمفتاح داخل تطبيق مصادقة موثوق. لا ترسله لأي شخص ولا تلتقط له صورة.</p></section>':'';
  const verifyBlock=!enabled&&pending?'<form id="mfa-verify18" class="panel"><label class="field">رمز التحقق المكوّن من 6 أرقام<input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" minlength="6" maxlength="6" required dir="ltr"></label><button class="btn">تأكيد وتفعيل</button><p id="mfa-status18" role="status"></p></form>':'';
  setView(v,'<a class="back" href="#admin-center">‹ الإدارة</a><h1>أمان حساب الإدارة</h1><section class="panel"><h2>المصادقة الثنائية (TOTP)</h2>'+body+qrBlock+verifyBlock+'<p id="mfa-global-status18" role="status"></p></section><p class="muted">الحسابات التي فعّلت TOTP مطالبة بالتحقق عند دخول الإدارة. لن نفرض AAL2 على قاعدة البيانات قبل اكتمال تسجيل جميع المسؤولين واختبار مسار الاسترداد.</p>');
  const status=msg=>{const el=main.querySelector('#mfa-global-status18');if(el)el.textContent=msg;};
  const enroll=main.querySelector('#mfa-enroll18');
  if(enroll)enroll.onclick=async()=>{if(busy)return;busy=true;enroll.disabled=true;try{enrollment=await api.mfaEnroll();if(!enrollment?.id||!enrollment?.totp?.secret)throw Error();pending={id:enrollment.id,factor_type:'totp',status:'unverified'};try{challengeId=(await api.mfaChallenge(enrollment.id))?.id||null;if(!challengeId)throw Error();}catch{challengeId=null;render();status('تم إنشاء التسجيل. امسح رمز QR ثم أعد محاولة التحقق.');return;}render();}catch{status('تعذر بدء التسجيل. حدّث الصفحة وحاول مرة أخرى.');enroll.disabled=false;}finally{busy=false;}};
  const challenge=main.querySelector('#mfa-challenge18');
  if(challenge)challenge.onclick=async()=>{if(busy)return;busy=true;challenge.disabled=true;try{const result=await api.mfaChallenge(pending.id);challengeId=result?.id||null;if(!challengeId)throw Error();const form=main.querySelector('#mfa-verify18');if(form)form.elements.code.focus();status('أدخل الرمز الظاهر في تطبيق المصادقة.');}catch{status('تعذر بدء التحقق. حاول مرة أخرى.');challenge.disabled=false;}finally{busy=false;}};
  const remove=main.querySelector('#mfa-remove18');
  if(remove)remove.onclick=async()=>{if(busy)return;busy=true;remove.disabled=true;try{await api.mfaRemovePending(pending.id);payload=await api.mfaFactors();pending=factors().find(f=>f?.factor_type==='totp'&&f.status==='unverified');enrollment=null;challengeId=null;render();}catch{status('تعذر إزالة التسجيل غير المكتمل.');remove.disabled=false;}finally{busy=false;}};
  const form=main.querySelector('#mfa-verify18');
  if(form)form.onsubmit=async e=>{e.preventDefault();if(busy)return;const code=form.elements.code.value.trim();if(!/^[0-9]{6}$/.test(code))return;busy=true;form.querySelector('button').disabled=true;try{if(!challengeId)challengeId=(await api.mfaChallenge(pending.id))?.id;if(!challengeId)throw Error();await api.mfaVerify(pending.id,challengeId,code);payload=await api.mfaFactors();verified=factors().filter(f=>f?.factor_type==='totp'&&f.status==='verified');pending=factors().find(f=>f?.factor_type==='totp'&&f.status==='unverified');enrollment=null;challengeId=null;render();}catch{const message=main.querySelector('#mfa-status18');if(message)message.textContent='رمز التحقق غير صحيح أو انتهت صلاحيته. اطلب رمزًا جديدًا وحاول مرة أخرى.';form.querySelector('button').disabled=false;}finally{busy=false;}};
 };
 render();
}

const route17=route;
route=function(){
 const [p,a='0',b='',c='']=(location.hash.slice(1)||'home').split('/');
 const jobs={
  'admin-accounts':v=>adminAccountsControl18(v,a,b),
  'admin-accounts-control':v=>adminAccountsControl18(v,a,b),
  'admin-businesses-control':v=>adminBusinessesControl18(v,a,b),
  'admin-control-audit':v=>adminControlAudit18(v,a,b,c),
  'admin-security':adminSecurity18
 };
 if(!Object.hasOwn(jobs,p))return route17();
 const v=++viewVersion;main.hidden=false;main.innerHTML='<p role="status">جاري تحميل أدوات التحكم…</p>';
 Promise.resolve().then(()=>jobs[p](v)).catch(()=>{if(current(v))setView(v,empty('هذه الصلاحية متاحة للسوبر أدمن فقط','تأكد من تسجيل الدخول بحساب المالك.'));});
};
