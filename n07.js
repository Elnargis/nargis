'use strict';
// Never trust a session supplied through a URL. Clean the callback and require
// normal credential login; confirmation itself is performed by Supabase Auth.
function confirmationReturn(hash){
 const p=new URLSearchParams(hash.replace(/^#/,''));
 if(!['access_token','refresh_token','error','error_code','error_description'].some(k=>p.has(k)))return null;
 return p.has('error')||p.has('error_code')||p.has('error_description')?'error':'login';
}
const callback07=confirmationReturn(location.hash);
if(callback07)history.replaceState(null,'',location.pathname+'#auth-return/'+callback07);
function reportTargetLink17(r){const keys={business_id:'businesses',post_id:'community_posts',offer_id:'offers',catalog_id:'catalog_items'};const found=Object.entries(keys).find(([k])=>validId(r[k]));return found?`<a class="btn secondary" href="#exact-review/${found[1]}/${esc(r[found[0]])}">فتح المحتوى محل البلاغ للمراجعة</a>`:'<p class="muted">المحتوى غير متاح.</p>';}
const moderationTables={
 businesses:{label:'الأنشطة',key:'id',fields:'id,name,description,status,created_at,public_location,hours_text,service_mode,public_phone,area_id,category_id,business_subcategories(name)'},
 catalog_items:{label:'المنتجات والخدمات',key:'id',fields:'id,business_id,name,description,status,created_at,kind,price,available'},
 offers:{label:'العروض',key:'id',fields:'id,business_id,title,description,status,created_at,price,old_price,starts_at,ends_at'},
 community_posts:{label:'المنشورات',key:'id',fields:'id,title,description,status,closed,created_at,kind,area_id,price,source,contact_phone,expires_at'},
 request_replies:{label:'الردود',key:'id',fields:'id,post_id,business_id,message,status,created_at,price'},
 business_verifications:{label:'التوثيق',key:'business_id',fields:'business_id,status,created_at'},
 reports:{label:'البلاغات',key:'id',fields:'id,reason,status,created_at,business_id,post_id,offer_id,catalog_id'},
 loyalty_programs:{label:'الولاء',key:'id',fields:'id,business_id,reward,status,created_at,target'},
 group_campaigns:{label:'الشراء الجماعي',key:'id',fields:'id,business_id,title,description,status,created_at,price,target,joined_count,ends_at'}
};
function moderationSpec(table,state,page){
 if(!Object.hasOwn(moderationTables,table))throw Error('invalid table');
 const meta=moderationTables[table],states=table==='reports'?['pending','resolved','dismissed']:['pending','approved','rejected','suspended'];
 if(!['all',...states].includes(state))throw Error('invalid state');
 const n=Number(page);if(!Number.isSafeInteger(n)||n<0||n>10000)throw Error('invalid page');
 const params={select:meta.fields+',review_revision,review_reason',order:'created_at.desc,'+meta.key+'.desc',limit:'31',offset:String(n*30)};
 if(state!=='all')params.status='eq.'+state;if(table==='community_posts'&&state==='pending'){params.closed='eq.false';params.expires_at='gt.'+new Date().toISOString();}
 return {meta,states,params,n};
}
async function moderate07(v,table,state='pending',page='0',rawQuery=''){
 if(!await needAdmin(v)||!current(v))return;
 const {meta,states,params,n}=moderationSpec(table,state,page);
 let query='';
 if(table==='businesses'){
  try{query=decodeURIComponent(String(rawQuery||''))}catch{query=''}
  query=query.replace(/[^\\p{L}\\p{M}\\p{N}\\s_-]/gu,' ').replace(/\s+/g,' ').trim().slice(0,80);
  if(query)params.name='ilike.*'+query+'*';
 }
 const rows=await api.rest(table,params);
 const encodedQuery=query?'/'+encodeURIComponent(query):'';
 const link=(s,p)=>'#moderate/'+table+'/'+s+'/'+p+encodedQuery;
 const searchForm=table==='businesses'?'<form id="moderation-business-search07" class="panel"><label class="field" for="moderation-business-name07">ابحث باسم النشاط<input id="moderation-business-name07" name="q" type="search" maxlength="80" autocomplete="off" placeholder="اكتب اسم النشاط أو جزءًا منه" value="'+esc(query)+'"></label><div class="actions"><button class="btn" type="submit">بحث</button>'+(query?'<a class="btn secondary" href="'+link(state,0).replace(encodedQuery,'')+'">مسح البحث</a>':'')+'</div></form>':'';
 const noResults=empty(query?'لا توجد أنشطة مطابقة':'لا توجد عناصر',query?'جرّب جزءًا آخر من اسم النشاط.':'جرب حالة أخرى.');
 if(!setView(v,`<a class="back" href="#admin-center">‹ الإدارة</a><h1>إدارة ${esc(meta.label)}</h1>${searchForm}<div class="chips">${['all',...states].map(s=>`<a class="chip" ${s===state?'aria-current="page"':''} href="${link(s,0)}">${esc(s==='all'?'الكل':n05Status(s))}</a>`).join('')}</div>${rows.length?rows.slice(0,30).map(r=>`<article class="panel"><h2>${esc(r.title||r.name||r.reward||meta.label)}</h2><p>${esc(r.description||r.message||r.reason||'')}</p>${typeof reviewDetails12==='function'?reviewDetails12(r):''}${r.business_subcategories?.name?`<p>التخصص: ${esc(r.business_subcategories.name)}</p>`:''}<p class="muted">${esc(n05Status(r.status))}${r.closed?' · مغلق':postExpired16(r)?' · انتهت الصلاحية':''}</p><details class="v5-technical-details"><summary>معرّف العنصر</summary><small dir="ltr">${esc(r[meta.key])}</small></details>${r.business_id?`<p><a class="back" href="#store/${esc(r.business_id)}">عرض النشاط</a></p>`:''}${r.post_id?`<p><a class="back" href="#post/${esc(r.post_id)}">عرض المنشور</a></p>`:''}${table==='reports'?reportTargetLink17(r):''}${table==='business_verifications'?`<a class="btn" href="#exact-review/business_verifications/${esc(r[meta.key])}">فتح تفاصيل التوثيق واتخاذ القرار</a>`:reasonField14(r.review_reason)}<div class="actions">${(table==='business_verifications'?[]:states).filter(s=>s!=='pending'&&s!==r.status&&!(table==='community_posts'&&s==='approved'&&(r.closed||postExpired16(r)))).map(s=>`<button class="btn secondary" data-mod-id="${esc(r[meta.key])}" data-mod-status="${s}">${esc(({approved:'نشر',rejected:'رفض',suspended:'إيقاف',resolved:'تمت المعالجة',dismissed:'حفظ دون إجراء'})[s]||n05Status(s))}</button>`).join('')}</div><p role="status" class="muted mod-note"></p></article>`).join(''):noResults}<div class="actions">${n>0?`<a class="btn secondary" href="${link(state,n-1)}">السابق</a>`:''}${rows.length>30?`<a class="btn secondary" href="${link(state,n+1)}">التالي</a>`:''}</div>`))return;
 if(table==='businesses'){
  const form=main.querySelector('#moderation-business-search07');
  form.onsubmit=e=>{e.preventDefault();const value=form.elements.q.value.trim();location.hash='#moderate/businesses/'+state+'/0'+(value?'/'+encodeURIComponent(value):'');};
 }
 main.querySelectorAll('[data-mod-id]').forEach(btn=>btn.onclick=async()=>{
  const id=btn.dataset.modId,next=btn.dataset.modStatus,row=rows.find(r=>r[meta.key]===id);if(!row||!Number.isSafeInteger(row.review_revision)||!validId(id)||!states.includes(next)||next==='pending')return;
  if(!await confirmDecisionV5('تأكيد تغيير حالة العنصر؟')||!current(v))return;
  btn.disabled=true;try{const reason=reviewReason14(btn.closest('article'),next);await write05(table,{status:next,review_reason:reason},{[meta.key]:'eq.'+id,status:'eq.'+row.status,review_revision:'eq.'+row.review_revision},'PATCH');if(current(v))route();}catch(err){btn.disabled=false;const note=btn.closest('article').querySelector('.mod-note');note.textContent=err.message?.startsWith('اذكر')?err.message:'تعذر تحديث الحالة. راجع الصلاحية أو حدّث القائمة.';}
 });
}
async function admin07(v){
 if(!await needAdmin(v))return;
 setView(v,`<h1>إدارة النرجس</h1><p class="muted">راجع المحتوى المنشور والمعلق والمرفوض والموقوف.</p><div class="feature-grid">${Object.entries(moderationTables).map(([t,m])=>`<a class="panel" href="#moderate/${t}/pending/0"><h2>${esc(m.label)}</h2><span class="tag">مراجعة وإدارة</span></a>`).join('')}<a class="panel" href="#photo-review"><h2>مراجعة الصور</h2></a><a class="panel" href="#audit-log"><h2>سجل المراجعات</h2></a><a class="panel" href="#taxonomy"><h2>التصنيفات الفرعية</h2></a></div>`);
}
function wireResend11(){const f=main.querySelector('#resend-confirmation');if(!f)return;f.onsubmit=async e=>{e.preventDefault();const b=f.querySelector('button');b.disabled=true;try{await api.resendConfirmation(new FormData(f).get('email').trim());status('resend-status','لو الحساب بحاجة للتأكيد، راجع بريدك الإلكتروني.');}catch{status('resend-status','تعذر إرسال الطلب الآن. حاول لاحقًا.');}finally{b.disabled=false;}};}
const route06=route;
route=function(){
 const [page,kind,state='pending',offset='0',searchQuery='']=(location.hash.slice(1)||'home').split('/');
 if(['admin','review-items','review-community','review05'].includes(page)){location.hash='admin-center';return;}
 if(page==='moderate'||page==='admin-center'){const v=++viewVersion;main.textContent='جاري التحميل…';(page==='moderate'?moderate07(v,kind,state,offset,searchQuery):admin07(v)).catch(()=>fail(v));return;}
 if(page==='auth-return'){
  ++viewVersion;
  main.innerHTML=`<section class="panel"><h1>${kind==='error'?'تعذر تأكيد الحساب':'أكمل تسجيل الدخول'}</h1><p>${kind==='error'?'قد يكون الرابط منتهيًا. راجع بريدك أو اطلب رابطًا جديدًا من الإدارة.':'رجعت من رابط تأكيد البريد. سجل دخولك بالبريد وكلمة المرور للتحقق من حسابك.'}</p><a class="btn" href="#account">حسابي</a><form id="resend-confirmation"><label class="field">البريد الإلكتروني<input type="email" name="email" autocomplete="email" required></label><button class="btn secondary">إعادة إرسال رسالة التأكيد</button><p role="status" id="resend-status"></p></form></section>`;
  wireResend11();
  return;
 }
 return route06();
};
