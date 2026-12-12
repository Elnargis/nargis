'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const origin='http://127.0.0.1:4173',id=n=>String(n).padStart(8,'0')+'-0000-4000-8000-000000000001',uid=id(1),bid=id(2),pid=id(3),lid=id(4),mid=id(5),rid=id(6),phid=id(7),aid=id(8),replyId=id(9),other=id(10);
const mode=process.argv[2],role=mode.startsWith('admin-')?'control':mode.startsWith('merchant-')?'business':'resident',entry=role==='business'?'/business.html':role==='control'?'/control.html':'/';
const now='2026-01-01T00:00:00Z',future='2099-01-01T00:00:00Z';
const biz={id:bid,name:'نشاط اختبار معزول',description:'وصف نشاط اختباري',owner_id:uid,area_id:'n1',category_id:'shops',status:'approved',paused:false,review_revision:3,public_phone:'01000000000',public_location:'',hours_text:'',service_mode:'contact',created_at:now};
const post={id:pid,title:'طلب اختبار معزول',description:'تفاصيل طلب اختباري',author_id:other,kind:'request',area_id:'n1',status:'approved',closed:false,expires_at:future,created_at:now,review_revision:2,contact_phone:null};
let program={id:lid,business_id:bid,reward:'مكافأة اختبار',target:5,status:'approved',review_revision:2},balance=2,verification=null,details=null,appeal=null,decision={...biz,status:'rejected',review_reason:'سبب اختبار واضح'},photo=null,listingPhoto=null,report={id:rid,reason:'بلاغ اختبار معزول',status:'pending',review_revision:4,created_at:now,business_id:bid},request={id:aid,kind:'closure',requester_id:other,message:'طلب مراجعة اختباري',status:'pending',created_at:now},noticeRead=false,replies=[];
const known=['resident-activity','resident-photo','resident-explore','merchant-edit','merchant-life','merchant-loyalty','merchant-verify','merchant-photo','merchant-community','merchant-appeal','resident-appeal','admin-moderate','admin-photos','admin-requests','admin-exact','resident-notice','merchant-preview'];
if(!known.includes(mode))throw Error('unknown case '+mode);
(async()=>{const browser=await chromium.launch();try{
const ctx=await browser.newContext({viewport:{width:360,height:780},serviceWorkers:'block'}),violations=[],errors=[],calls=[];
let member=role==='control',foreign=false;
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+WzS0AAAAASUVORK5CYII=','base64');
const check=(ok,label)=>{if(!ok)violations.push(label)};
if(mode!=='resident-explore')await ctx.addInitScript(user=>localStorage.setItem('nargis-session-v2',JSON.stringify({access_token:'fixture',refresh_token:'fixture',expires_at:Math.floor(Date.now()/1000)+3600,user:{id:user}})),uid);
await ctx.route('**/*',async r=>{const req=r.request(),u=new URL(req.url()),method=req.method();if(u.origin===origin)return r.continue();if(u.origin!=='https://aaaaaaaaaaaaaaaaaaaa.supabase.co')return r.abort();
const h={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'};const json=(data,status=200)=>r.fulfill({status,headers:h,contentType:'application/json',body:JSON.stringify(data)});
if(method==='OPTIONS')return r.fulfill({status:204,headers:h});
const q=u.searchParams,t=u.pathname.split('/').pop(),d=['POST','PATCH','PUT'].includes(method)?req.postDataJSON():null;
if(u.pathname==='/auth/v1/user')return json({id:uid,email:'fixture@example.test'});
if(t==='admin_members')return json(member?[{user_id:uid}]:[]);
if(t==='profiles')return json([{id:uid,display_name:'حساب اختباري',contact_phone:'01000000000',area_id:'n1',building_number:'1'}]);
if(t==='businesses'){
 if(method==='PATCH'&&mode==='merchant-edit'){calls.push('edit');check(q.get('id')==='eq.'+bid&&q.get('owner_id')==='eq.'+uid&&d.description==='وصف النشاط بعد التعديل'&&d.contact_consent===true,'edit owner or fields');return json([{...biz,...d,status:'approved'}]);}
 if(mode==='merchant-appeal'&&q.get('status')==='in.(rejected,suspended)'){check(q.get('owner_id')==='eq.'+uid,'decision owner');return json([decision]);}
 if(q.get('id')==='eq.'+bid){if(role==='business'&&q.get('owner_id')){check(q.get('owner_id')==='eq.'+uid,'owned business scope');return json(foreign?[]:[biz]);}return json([biz]);}
 if(mode==='resident-activity'&&q.get('limit')==='10'){check(q.get('owner_id')==='eq.'+uid,'activity business scope');calls.push('activity-business');return json([biz]);}
 if(mode==='merchant-community'&&q.get('owner_id')==='eq.'+uid&&q.get('status')==='eq.approved')return json([biz]);
 return json([]);
}
if(t==='community_posts'){
 if(mode==='resident-appeal'&&q.get('status')==='in.(rejected,suspended)'){check(q.get('author_id')==='eq.'+uid,'decision author scope');return json([{...post,author_id:uid,status:'rejected',review_reason:'سبب اختبار واضح'}]);}
 if(mode==='resident-activity'&&q.get('limit')==='10'){check(q.get('author_id')==='eq.'+uid,'activity post scope');calls.push('activity-post');return json([{...post,author_id:uid}]);}
 if(q.get('id')==='eq.'+pid){if(mode==='resident-photo'){check(q.get('author_id')==='eq.'+uid,'photo post owner');return json(foreign?[]:[{...post,author_id:uid}]);}return json([post]);}
 if(mode==='merchant-community'&&q.get('kind')){check(q.get('status')==='eq.approved'&&q.get('closed')==='eq.false'&&q.get('expires_at')?.startsWith('gt.'),'public community scope');return json([post]);}
 return json([]);
}
if(t==='reports'){
 if(mode==='resident-activity'&&q.get('limit')==='10'){check(q.get('reporter_id')==='eq.'+uid,'activity report scope');calls.push('activity-report');return json([report]);}
 if(mode==='admin-moderate'){
  if(method==='PATCH'){calls.push('moderate');check(member&&q.get('id')==='eq.'+rid&&q.get('status')==='eq.pending'&&q.get('review_revision')==='eq.4'&&d.status==='dismissed'&&d.review_reason==='سبب اختبار القرار','moderation revision and reason');report={...report,...d,review_revision:5};return json([report]);}
  if(member&&q.get('status')==='eq.pending')return json(report.status==='pending'?[report]:[]);
 }
}
if(t==='moderation_audit'&&mode==='admin-moderate'){check(member&&q.get('limit')==='51','audit member/page');calls.push('audit');return json([{id:1,entity_type:'reports',entity_id:rid,actor_id:uid,previous_status:'pending',new_status:'dismissed',created_at:now}]);}
if(t==='set_business_pause'&&mode==='merchant-life'){calls.push('pause');check(d.p_business===bid&&d.p_revision===biz.review_revision&&d.p_paused===!biz.paused,'pause scope');biz.paused=d.p_paused;biz.review_revision++;return json(true);}
if(t==='business_verifications'&&['merchant-verify','admin-exact'].includes(mode)){
 if(method==='PATCH'){calls.push('verify-approve');check(member&&q.get('business_id')==='eq.'+bid&&q.get('review_revision')==='eq.1'&&q.get('status')==='eq.pending'&&d.status==='approved','verification review revision');verification={...verification,status:'approved',review_revision:2};return json([verification]);}
 return json(verification?[verification]:[]);
}
if(t==='verification_details'&&['merchant-verify','admin-exact'].includes(mode))return json(details?[details]:[]);
if(t==='submit_verification'&&mode==='merchant-verify'){calls.push('verify');check(d.p_business===bid&&d.p_revision===0&&d.p_method==='public_store'&&d.p_note==='مرجع تجاري عام للاختبار','verification payload');verification={business_id:bid,status:'pending',review_revision:1,created_at:now};details={method:d.p_method,note:d.p_note};return json(true);}
if(t==='merchant_metrics'&&mode==='merchant-loyalty'){check(d.p_business===bid,'metrics owner business');calls.push('metrics');return json([{event:'view',total:7}]);}
if(t==='loyalty_programs'&&mode==='merchant-loyalty'){
 if(method==='PATCH'){calls.push('program-edit');check(q.get('id')==='eq.'+lid&&q.get('status')==='eq.rejected'&&q.get('review_revision')==='eq.2'&&d.reward==='مكافأة اختبار محدثة'&&d.status==='pending','program revision');program={...program,...d,review_revision:3};return json([program]);}
 if(q.get('id')==='eq.'+lid){check(q.get('businesses.owner_id')==='eq.'+uid&&q.get('businesses.status')==='eq.approved','program owner scope');return json([program]);}
 if(q.get('business_id')==='eq.'+bid)return json([program]);
}
if(t==='loyalty_members'&&mode==='merchant-loyalty'&&q.get('program_id')==='eq.'+lid){if(q.get('id')){calls.push('member-search');check(q.get('id')==='eq.'+mid,'card exact scope');}return json([{id:mid,balance}]);}
if(t==='loyalty_events'&&mode==='merchant-loyalty'&&method==='POST'){calls.push('stamp');check(d.member_id===mid&&d.action==='stamp','stamp exact member');balance++;return json([{id:1,member_id:mid,action:'stamp'}]);}
if(t==='entity_photos'&&['resident-photo','merchant-photo','admin-photos'].includes(mode)){
 if(method==='POST'){calls.push('photo-upload');check(d[role==='resident'?'post_id':'business_id']===(role==='resident'?pid:bid)&&typeof d.image_b64==='string'&&d.image_b64.startsWith('/9j/')&&d.image_b64.length<=128000,'compressed JPEG and exact parent');photo={id:phid,...d,status:'approved',review_revision:1};return json([photo]);}
 if(method==='PATCH'){calls.push('photo-review');check(member&&q.get('id')==='eq.'+phid&&q.get('status')==='eq.pending'&&q.get('review_revision')==='eq.1'&&d.status==='approved','photo review scope');photo={...photo,status:'approved'};return json([photo]);}
 return json(photo&&(!q.get('status')||q.get('status')==='eq.'+photo.status)?[photo]:[]);
}
if(t==='listing_photos_v5'&&mode==='admin-photos'){
 if(method==='PATCH'){calls.push('listing-review');check(member&&q.get('id')==='eq.'+phid&&q.get('status')==='eq.approved'&&q.get('review_revision')==='eq.2'&&d.status==='suspended'&&d.review_reason==='سبب إيقاف الصورة','listing photo scope');listingPhoto={...listingPhoto,...d};return json([listingPhoto]);}
 return json(listingPhoto&&q.get('status')==='eq.'+listingPhoto.status?[listingPhoto]:[]);
}
if(t==='catalog_items'&&mode==='admin-photos')return json([{id:lid,name:'منتج اختبار'}]);
if(t==='request_replies'&&mode==='merchant-community'){
 if(method==='POST'){calls.push('reply');check(d.post_id===pid&&d.business_id===bid&&d.message==='رد تجاري اختباري','reply payload');replies=[{id:replyId,...d,status:'approved',created_at:now,businesses:biz}];return json(replies);}
 if(q.get('business_id'))return json([]);return json(replies);
}
if(t==='moderation_appeals'&&mode.endsWith('-appeal')){
 if(method==='POST'){calls.push('appeal');check(d.entity_type===(role==='business'?'businesses':'community_posts')&&d.entity_id===(role==='business'?bid:pid)&&d.revision===(role==='business'?3:2)&&d.message==='اعتراض اختباري واضح','appeal identity/revision');appeal={id:aid,...d,requester_id:uid,status:'pending',created_at:now};return json([appeal]);}
 if(q.get('limit')==='25'){check(q.get('requester_id')==='eq.'+uid&&q.get('entity_type')?.includes(role==='business'?'businesses':'community_posts'),'appeals owner/role scope');return json(appeal?[appeal]:[]);}
}
if(t==='account_requests'&&mode==='admin-requests'){
 if(method==='PATCH'){calls.push('request-decision');check(member&&q.get('id')==='eq.'+aid&&q.get('status')==='eq.pending'&&d.status==='accepted'&&d.response==='رد إداري اختباري','request decision scope');request={...request,...d};return json([request]);}
 if(q.get('status')==='eq.pending')return json(request.status==='pending'?[request]:[]);
}
if(t==='account_notices'&&mode==='resident-notice'){
 if(method==='PATCH'){calls.push('read');check(q.get('id')==='eq.1'&&q.get('recipient_id')==='eq.'+uid&&d.is_read===true,'notice recipient scope');noticeRead=true;return json([{id:1,is_read:true}]);}
 if(q.get('limit')==='25'){check(q.get('recipient_id')==='eq.'+uid,'notice list scope');return json([{id:1,entity_type:'reports',entity_id:rid,new_status:'resolved',created_at:now,is_read:noticeRead}]);}
}
if(method==='PATCH'||method==='DELETE'||(method==='POST'&&!u.pathname.includes('/rpc/')))violations.push('unexpected write '+t);
return json([]);});
const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
const open=async hash=>{await page.goto(origin+entry+hash);};
const go=async hash=>{await page.evaluate(h=>location.hash=h,hash);};
const click=async target=>{await target.waitFor();await target.evaluate(el=>el.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'}));await target.click();};
const visible=async (s)=>page.getByText(s,{exact:true}).first().waitFor();
const confirm=async()=>click(page.locator('dialog.v5-confirm-dialog button[value=confirm]'));
if(mode==='resident-activity'){await open('#activity');await visible('متابعة حسابي');await page.locator('a.activity-row12[href="#manage/'+bid+'"]').waitFor({state:'attached'});assert.equal(await page.locator('a.activity-row12[href="#manage/'+bid+'"]').isVisible(),false,'merchant-only link must stay hidden from resident role');await visible(post.title);await visible(report.reason);assert.deepEqual([...new Set(calls)].sort(),['activity-business','activity-post','activity-report']);}
if(mode==='resident-explore'){await open('#explore');await page.locator('#search-form input').fill('صيدلية');await click(page.locator('#search-form button'));await page.waitForFunction(()=>decodeURIComponent(location.hash)==='#search/صيدلية');await page.locator('#advanced input[name=q]').waitFor();assert.equal(await page.locator('#advanced input[name=q]').inputValue(),'صيدلية');}
if(mode.endsWith('-photo')&&!mode.startsWith('admin-')){const parent=role==='resident'?pid:bid;await open('#photo/'+(role==='resident'?'post':'business')+'/'+parent);const form=page.locator('#photo-form');await form.locator('input[type=file]').waitFor();const image=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=20;c.height=20;const x=c.getContext('2d');x.fillStyle='#1976d2';x.fillRect(0,0,20,20);return c.toDataURL('image/png').split(',')[1]});await form.locator('input[type=file]').setInputFiles({name:'fixture.png',mimeType:'image/png',buffer:Buffer.from(image,'base64')});await visible('الصورة جاهزة للحفظ.');await click(form.locator('button'));await visible('تم حفظ الصورة المنشورة.');foreign=true;await page.reload();await visible('الصورة غير متاحة للتعديل');assert.equal(await form.count(),0);assert.deepEqual(calls,['photo-upload']);}
if(mode==='merchant-edit'){await open('#edit/'+bid);await page.locator('textarea[name=description]').fill('وصف النشاط بعد التعديل');await click(page.locator('.business-next'));await page.locator('.business-consent input').check();await click(page.locator('.business-submit'));await page.waitForFunction(()=>location.hash==='#mine');foreign=true;await go('#edit/'+bid);await visible('تعذر تجهيز النموذج');assert.deepEqual(calls,['edit']);}
if(mode==='merchant-life'){await open('#business-life/'+bid);await click(page.locator('#pause14'));await visible('إعادة تشغيل النشاط');await click(page.locator('#pause14'));await visible('إيقاف مؤقت');assert.deepEqual(calls,['pause','pause']);}
if(mode==='merchant-verify'){await open('#verification-details/'+bid);const f=page.locator('#verification15');await f.locator('select').selectOption('public_store');await f.locator('textarea').fill('مرجع تجاري عام للاختبار');await click(f.locator('button'));await page.waitForFunction(()=>document.querySelector('#verification15 textarea')?.value==='مرجع تجاري عام للاختبار');assert.deepEqual(calls,['verify']);}
if(mode==='merchant-loyalty'){await open('#merchant05/'+bid);await visible('أدوات '+biz.name);await click(page.locator('a[href="#loyalty-member-search/'+bid+'"]'));const f=page.locator('#member-search16');await f.locator('input').fill('bad');await click(f.locator('button'));await visible('راجع رقم الكارت.');await f.locator('input').fill(mid);await click(f.locator('button'));await visible('الرصيد: 2 / 5');const old=await f.elementHandle();await click(page.locator('[data-n05-action=stamp]'));await page.waitForFunction(el=>!el.isConnected,old);await f.locator('input').waitFor();await f.locator('input').fill(mid);await click(f.locator('button'));await visible('الرصيد: 3 / 5');program.status='rejected';await go('#program/loyalty_programs/'+lid);await page.locator('#program-form12 input[name=reward]').fill('مكافأة اختبار محدثة');await click(page.locator('#program-form12 button'));await page.waitForFunction(h=>location.hash===h,'#merchant05/'+bid);assert.ok(calls.includes('stamp')&&calls.includes('program-edit')&&calls.includes('metrics'));}
if(mode==='merchant-community'){await open('#category/requests');await page.locator('a[href="#post/'+pid+'"]').first().waitFor();await click(page.locator('a[href="#post/'+pid+'"]').first());const f=page.locator('#reply-form');await f.locator('textarea').fill('رد تجاري اختباري');await click(f.locator('button'));await visible('رد تجاري اختباري');assert.deepEqual(calls,['reply']);}
if(mode.endsWith('-appeal')){const type=role==='business'?'businesses':'community_posts';await open('#decisions/'+type+'/0');await visible('سبب اختبار واضح');const f=page.locator('.appeal-form14');await f.locator('textarea').fill('اعتراض اختباري واضح');await click(f.locator('button'));await visible('الاعتراضات');await visible('اعتراض اختباري واضح');assert.deepEqual(calls,['appeal']);}
if(mode==='admin-moderate'){await open('#moderate/reports/pending/0');await page.locator('[data-reason14]').fill('سبب اختبار القرار');await click(page.locator('[data-mod-status=dismissed]'));await confirm();await visible('لا توجد عناصر');await go('#audit-log');await visible('سجل المراجعات');await page.locator('.audit-row').waitFor();assert.ok(calls.includes('audit'));member=false;await go('#moderate/reports/pending/0');await visible('غير مصرح');assert.equal(calls.filter(c=>c==='moderate').length,1);}
if(mode==='admin-photos'){photo={id:phid,business_id:bid,status:'pending',review_revision:1};listingPhoto={id:phid,catalog_id:lid,status:'approved',review_revision:2};await open('#photo-review/0/pending');await click(page.locator('[data-photo-review][data-state=approved]'));await visible('لا توجد صور في هذه الحالة');await go('#listing-photo-review/0/approved');await page.locator('[data-reason14]').fill('سبب إيقاف الصورة');await click(page.locator('[data-v5-photo-decision]'));await visible('لا توجد صور في هذه الحالة');assert.deepEqual(calls,['photo-review','listing-review']);}
if(mode==='admin-requests'){await open('#request-admin/account_requests/pending/0');const f=page.locator('.decision14');await f.locator('textarea').fill('رد إداري اختباري');await click(f.locator('button[value=accepted]'));await visible('لا توجد طلبات');assert.deepEqual(calls,['request-decision']);}
if(mode==='admin-exact'){verification={business_id:bid,status:'pending',review_revision:1,created_at:now};await open('#exact-review/business_verifications/'+bid);await page.locator('[data-exact15=approved]').waitFor();assert.ok(await page.locator('[data-exact15=approved]').isDisabled());details={method:'public_store',note:'مرجع تحقق اختباري'};await page.reload();await visible(details.note);await click(page.locator('[data-exact15=approved]'));await confirm();await page.locator('[data-exact15=approved]').waitFor({state:'detached'});assert.deepEqual(calls,['verify-approve']);}
if(mode==='resident-notice'){await open('#notices');await page.locator('[data-read13="1"]').waitFor();await click(page.locator('[data-read13="1"]'));await page.locator('[data-read13="1"]').waitFor({state:'detached'});assert.deepEqual(calls,['read']);}
if(mode==='merchant-preview'){await open('#preview-business');await page.waitForFunction(()=>document.getElementById('main')?.getAttribute('aria-busy')==='false');assert.equal(await page.getByText('الصفحة غير موجودة',{exact:true}).count(),0,'legacy preview route is dead');assert.ok(await page.locator('h1').filter({hasText:/معاينة|أضف نشاطك|تعديل النشاط/}).count(),'preview must expose an intentional compatible path');}
await ctx.unrouteAll({behavior:'wait'});assert.deepEqual(violations,[]);assert.deepEqual(errors,[]);console.log('PASS V10 '+mode+' isolated browser: '+calls.join(', '));await ctx.close();
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
