'use strict';
// The boot screenshot intentionally holds the runtime request; don't wait for document.fonts.ready.
process.env.PW_TEST_SCREENSHOT_NO_FONTS_READY='1';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const origin='http://127.0.0.1:4173',api=process.env.NARGIS_FIXTURE_API||'https://bgvexegmjzzwjnovikqx.supabase.co';
const bid='11111111-1111-4111-8111-111111111111',uid='22222222-2222-4222-8222-222222222222',iid='33333333-3333-4333-8333-333333333333';
const business={id:bid,owner_id:uid,name:'نشاط اختباري معزول',description:'بيانات واجهة اصطناعية للاختبار فقط',category_id:'shops',area_id:'n1',status:'approved',paused:false,public_phone:'01000000000',public_location:'مكان اختباري',hours_text:'10 ص - 8 م',service_mode:'contact',created_at:'2026-12-01T00:00:00Z',review_revision:1};
const item={id:iid,business_id:bid,kind:'product',name:'عنصر اختباري',description:'واجهة فقط',price:25,available:true,status:'approved'};
const offer={id:'44444444-4444-4444-8444-444444444444',business_id:bid,title:'عرض اختباري',description:'واجهة فقط',price:20,old_price:25,starts_at:'2026-12-01T00:00:00Z',ends_at:'2099-01-01T00:00:00Z',status:'approved'};
fs.mkdirSync('inner-evidence',{recursive:true});
async function main(){
 const browser=await chromium.launch();
 try{

 // Exercise Google PKCE in a real browser, entirely against isolated fixtures.
 // Named HTTPS origins are intercepted locally; no request reaches Google or the live apps.
 for(const [role,host] of Object.entries({resident:'elnargis.pages.dev',business:'nargis-business.pages.dev',control:'nargis-admin.pages.dev'})){
  const base='https://'+host,entry=role==='resident'?'index.html':role+'.html';
  const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
  await ctx.addInitScript(r=>sessionStorage.setItem('nargis-install-offer-v2:'+r,'1'),role);
  const page=await ctx.newPage();let challenge='',exchanges=0,profile=role==='control'?{id:uid,display_name:'حساب اختباري',area_id:'n1',building_number:'999',contact_phone:'01012345678'}:null,claimCalls=0,mailCalls=0,providerEnabled=false,accessState='none',requestCalls=0,decisionCalls=0,requestRow={user_id:'77777777-7777-4777-8777-777777777777',email:'qa-applicant@example.invalid',display_name:'مدير اختباري',state:'pending',revision:1};
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const cors={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
  await ctx.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url()),p=u.pathname;
   if(u.origin===base){
    const file=p==='/'?entry:p.slice(1);
    if(file.includes('..')||!fs.existsSync('dist/'+file)||!fs.statSync('dist/'+file).isFile())return route.fulfill({status:404,body:''});
    return route.fulfill({path:'dist/'+file});
   }
   if(u.origin!==api)return route.abort();
   const json=(data,status=200)=>route.fulfill({status,headers:cors,contentType:'application/json',body:JSON.stringify(data)});
   if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
   if(p==='/auth/v1/settings')return json({external:{google:providerEnabled}});
   if(p==='/auth/v1/authorize'){
    assert.equal(u.searchParams.get('provider'),'google');assert.equal(u.searchParams.get('redirect_to'),base+'/');assert.equal(u.searchParams.get('code_challenge_method'),'s256');
    challenge=u.searchParams.get('code_challenge');assert.match(challenge,/^[A-Za-z0-9_-]{43}$/);
    // A real navigation from the provider page ensures the destination is intercepted as well.
    return route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><script>location.replace('+JSON.stringify(base+'/?code=isolated-google-code')+')</script>'});
   }
   if(p==='/auth/v1/token'&&u.searchParams.get('grant_type')==='pkce'){
    const body=req.postDataJSON();assert.equal(body.auth_code,'isolated-google-code');
    assert.equal(require('node:crypto').createHash('sha256').update(body.code_verifier).digest('base64url'),challenge);
    exchanges++;
    return json({access_token:'isolated-google-access',refresh_token:'isolated-google-refresh',expires_in:3600,user:{id:uid,email:'qa@example.invalid'}});
   }
   if(['/auth/v1/signup','/auth/v1/recover','/auth/v1/resend'].includes(p)){mailCalls++;return json({},400);}
   if(p==='/auth/v1/user')return json({id:uid,email:'qa@example.invalid'});
   if(p==='/rest/v1/profiles'){if(req.method()==='POST'||req.method()==='PATCH')profile={...profile,id:uid,...req.postDataJSON()};return json(profile?[profile]:[]);}
   if(p==='/rest/v1/rpc/claim_first_admin'){claimCalls++;return json(false);}
   if(p==='/rest/v1/rpc/v5_admin_access_status')return json(accessState);
   if(p==='/rest/v1/rpc/v5_request_admin'){requestCalls++;accessState='pending';return json(accessState);}
   if(p==='/rest/v1/rpc/v5_admin_access_list')return accessState==='super_admin'?json([requestRow]):json({},403);
   if(p==='/rest/v1/rpc/v5_decide_admin'){assert.equal(accessState,'super_admin');const d=req.postDataJSON();assert.equal(d.p_user,requestRow.user_id);assert.equal(d.p_revision,requestRow.revision);decisionCalls++;requestRow={...requestRow,state:d.p_action==='approve'?'approved':d.p_action==='revoke'?'revoked':'rejected',revision:requestRow.revision+1};return json(true);}
   return json([]);
  });
  try{
   await page.goto(base+'/#account');
   await page.locator('#google-signin').waitFor({timeout:20000});
   const brand=page.locator('.lock-auth-brand img');
   await brand.waitFor({timeout:10000});
   await page.waitForFunction(()=>document.querySelector('.lock-auth-brand img')?.naturalWidth>0);
   const art=await brand.evaluate(el=>({fit:getComputedStyle(el).objectFit,width:el.getBoundingClientRect().width,height:el.getBoundingClientRect().height,naturalWidth:el.naturalWidth,naturalHeight:el.naturalHeight}));
   assert.equal(art.fit,'contain',role+' logo must not crop');
   assert.ok(art.width>art.height&&art.naturalWidth>art.naturalHeight,role+' wide logo preserved');
   assert.ok(await page.locator('#google-signin').evaluate(el=>el.getBoundingClientRect().height>=48));
   console.log('PASS '+role+' account full artwork and accessible sign-in button');
   assert.equal(await page.locator('#auth-form').count(),0);
   await page.locator('#google-signin').click();
   await page.waitForFunction(()=>document.querySelector('#auth-status')?.textContent.includes('تعذر الاتصال'));
   assert.equal(await page.locator('#auth-form,#auth-switch,a[href="#recover"]').count(),0);
   for(const legacy of ['recover','reset-password','auth-return']){
    await page.goto(base+'/#'+legacy);await page.waitForFunction(()=>location.hash==='#account');
    await page.locator('#google-signin').waitFor({timeout:20000});
   }
   providerEnabled=true;
   await page.screenshot({path:'inner-evidence/'+role+'-google-auth.png',animations:'disabled'});
   await page.locator('#google-signin').click();
   try{await page.locator('#profile-form').waitFor({timeout:20000});}catch(e){console.log('GOOGLE FIXTURE DEBUG '+JSON.stringify({role,origin:new URL(page.url()).origin,hash:new URL(page.url()).hash,hasCode:new URL(page.url()).searchParams.has('code'),exchanges,challenge:!!challenge,errors,status:await page.locator('#auth-status').textContent({timeout:1000}).catch(()=>null)}));throw e;}
   assert.equal(exchanges,1);assert.equal(new URL(page.url()).search,'');
   if(role!=='control'){
    await page.locator('#profile-form input[name=display_name]').fill('حساب اختباري');
    await page.locator('#profile-form select[name=area_id]').selectOption('n1');
    await page.locator('#profile-form input[name=contact_phone]').fill('01012345678');
    await page.locator('#profile-form input[name=building_number]').fill('25');
    await page.locator('#profile-form button[type=submit]').click();
    await page.waitForFunction(()=>['#home','#mine'].includes(location.hash));
    assert.equal(profile.contact_phone,'01012345678');assert.equal(profile.building_number,'25');
   }else{
    await page.locator('#owner-invite29').waitFor();
    await page.getByRole('button',{name:'طلب صلاحية إدارة',exact:true}).click();
    await page.waitForFunction(()=>document.querySelector('#owner-invite29 [role=status]')?.textContent.includes('قيد المراجعة'));
    assert.equal(requestCalls,1);assert.equal(await page.locator('[data-v5-decision]').count(),0);
    assert.equal(claimCalls,0);
   }
   await page.goto(base+'/#account');
   if(role==='resident'){await page.locator('.commerce-account-hero').waitFor({timeout:20000});assert.match(await page.locator('.commerce-account-hero h1').innerText(),/حساب اختباري/);assert.equal(await page.locator('.commerce-profile-fold').evaluate(e=>e.open),false);assert.equal(await page.locator('.commerce-account-hero .ui05-kicker:visible,.commerce-account-hero .ui05-back:visible').count(),0);await page.screenshot({path:'inner-evidence/resident-v4-account.png',fullPage:true,animations:'disabled'});await page.locator('.commerce-profile-fold summary').click();}
   await page.locator('#profile-form').waitFor({timeout:20000});
   assert.equal(exchanges,1);assert.equal(mailCalls,0);assert.equal(claimCalls,0);
   if(role!=='control')assert.equal(await page.locator('#profile-form input[name=building_number]').inputValue(),'25');
   else {
    const building=page.locator('#profile-form input[name=building_number]');
    assert.equal(await building.inputValue(),'999');
    await building.fill('');
    await page.locator('#profile-form input[name=display_name]').fill('حساب اختباري');
    await page.locator('#profile-form button[type=submit]').click();
    await page.waitForFunction(()=>document.querySelector('#profile-status')?.textContent.includes('تم حفظ الحساب'));
    assert.equal(profile.building_number,null);
    assert.equal(profile.contact_phone,'01012345678');
    console.log('PASS V5 control legacy building can be explicitly cleared without dropping phone');
    accessState='admin';await page.reload();await page.locator('#owner-invite29').waitFor();await page.waitForFunction(()=>document.querySelector('#owner-invite29 [role=status]')?.textContent.includes('مدير محتوى'));
    assert.equal(await page.locator('[data-v5-decision]').count(),0);
    accessState='super_admin';await page.reload();await page.locator('[data-v5-decision=approve]').waitFor();assert.equal(await page.locator('[data-v5-decision=approve]').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(22, 101, 52)');assert.equal(await page.locator('[data-v5-decision=reject]').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(166, 27, 36)');assert.equal(await page.locator('[data-v5-decision=approve]').evaluate(e=>getComputedStyle(e).color),'rgb(255, 255, 255)');await page.screenshot({path:'inner-evidence/control-v5-admin-access.png',fullPage:true,animations:'disabled'});
    await page.locator('[data-v5-decision=approve]').click();await page.locator('[data-v5-decision=revoke]').waitFor();assert.equal(decisionCalls,1);
    await page.locator('[data-v5-decision=revoke]').click();assert.equal(decisionCalls,1);
    await page.locator('.v5-admin-request textarea').fill('سحب صلاحية اختباري');await page.locator('[data-v5-decision=revoke]').click();await page.waitForFunction(()=>document.querySelector('.v5-admin-request')?.textContent.includes('مسحوبة الصلاحية'));
    assert.equal(decisionCalls,2);console.log('PASS V5 browser access request, admin exclusion, owner approve and revoke with required reason');
   }
   console.log('PASS '+role+' isolated Google PKCE browser callback, session persistence and profile/role protection');
  }finally{await ctx.close();}
 }
 // Exercise the invitation separately so the other acceptance cases start with it dismissed.
 for(const role of ['resident','business','control']){
  const ctx=await browser.newContext({viewport:{width:360,height:800},isMobile:true,hasTouch:true,serviceWorkers:'block'});
  await ctx.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  await ctx.route(api+'/**',route=>route.fulfill({status:200,headers:{'access-control-allow-origin':'*'},contentType:'application/json',body:'[]'}));
  const page=await ctx.newPage(),entry=role==='resident'?'index.html':role+'.html',start={resident:'home',business:'mine',control:'admin-center'}[role];
  await page.goto(origin+'/'+entry+'#'+start);
  const sheet=page.locator('.install-offer[open]');
  await sheet.waitFor({timeout:20000});
  assert.equal(await page.locator('body[data-booting]').count(),0);
  assert.match(await sheet.locator('h2').innerText(),/النرجس/);
  await page.screenshot({path:'inner-evidence/'+role+'-install-offer.png',animations:'disabled'});
  await sheet.locator('.install-offer-primary').click();
  await sheet.locator('.install-offer-guide').waitFor();
  await sheet.locator('.install-offer-later').click();
  const installEntry=page.locator('#install-app');await installEntry.waitFor();assert.ok(await installEntry.evaluate(e=>e.getBoundingClientRect().height>=60));assert.equal(await installEntry.locator('.install-entry-icon').count(),1);assert.equal(await installEntry.locator('.install-entry-copy small').count(),1);if(role==='resident'){assert.equal(await installEntry.evaluate(e=>e.closest('.resident-install-slot')!==null),true);const hero=page.locator('.resident-offer-link>img');await hero.evaluate(e=>e.decode());assert.equal(await hero.evaluate(e=>e.naturalWidth),224);assert.equal(await hero.evaluate(e=>e.naturalHeight),149);}await page.screenshot({path:'inner-evidence/'+role+'-install-entry-redesign.png',animations:'disabled'});
  await sheet.waitFor({state:'detached'});
  await page.reload();await page.locator('body:not([data-booting])').waitFor();await page.waitForTimeout(700);
  assert.equal(await sheet.count(),0,'offer must not repeat on refresh');
  if(role==='resident'){
   for(const width of [320,360,390,430]){
    await page.setViewportSize({width,height:800});
    const result=await page.locator('#region').evaluate(select=>{select.focus();const region=select.closest('.region'),actions=document.querySelector('#ref-head-actions'),a=region.getBoundingClientRect(),b=actions.getBoundingClientRect();return {outline:getComputedStyle(select).outlineStyle,radius:getComputedStyle(region).borderRadius,overlap:a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top,overflow:document.documentElement.scrollWidth>innerWidth+1};});
    assert.equal(result.outline,'none');assert.equal(result.overlap,false);assert.equal(result.overflow,false);
    await page.screenshot({path:'inner-evidence/resident-header-'+width+'.png',animations:'disabled'});
   }
  }
  await page.locator('#install-app').click();
  await sheet.waitFor();
  await page.evaluate(()=>{window.__installCalls=0;const e=new Event('beforeinstallprompt',{cancelable:true});e.prompt=async()=>{window.__installCalls++};e.userChoice=Promise.resolve({outcome:'accepted'});window.dispatchEvent(e)});
  await sheet.locator('.install-offer-primary').click();
  await sheet.waitFor({state:'detached'});
  assert.equal(await page.evaluate(()=>window.__installCalls),1);
  await page.evaluate(()=>window.dispatchEvent(new Event('appinstalled')));
  await page.locator('#install-app').waitFor({state:'detached'});
  console.log('PASS '+role+' branded install offer, manual guidance, no repeat, native prompt and installed suppression');
  await ctx.close();
 }
 for(const role of ['resident','business','control']){
  const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
  await ctx.addInitScript(()=>{for(const r of ['resident','business','control'])sessionStorage.setItem('nargis-install-offer-v2:'+r,'1')});
  const page=await ctx.newPage(),requests=[];let successfulLogin=false,savedProfile=null;
  await ctx.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  await ctx.route(api+'/**',async route=>{
    const req=route.request(),p=new URL(req.url()).pathname;
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'};
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
    if(req.method()==='POST'&&['/auth/v1/token','/auth/v1/signup','/auth/v1/recover'].includes(p)){
      requests.push({p,body:req.postDataJSON()});
      if(p==='/auth/v1/token'&&successfulLogin)return route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify({access_token:'fixture-token',refresh_token:'fixture-refresh',expires_in:3600,user:{id:uid,email:'qa@example.invalid'}})});
      return route.fulfill({status:p==='/auth/v1/token'?400:200,headers,contentType:'application/json',body:'{}'});
    }
    if(p==='/auth/v1/user')return route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify({id:uid,email:'qa@example.invalid'})});
    if(p==='/rest/v1/profiles'){if(req.method()==='POST'||req.method()==='PATCH')savedProfile={id:uid,...req.postDataJSON()};return route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify(savedProfile?[savedProfile]:[])});}
    return route.fulfill({status:200,headers,contentType:'application/json',body:'[]'});
  });
  const entry=role==='resident'?'index.html':role+'.html';
  await page.goto(origin+'/'+entry+'#account');
  await page.locator('#auth-form input[name=email]').waitFor({timeout:20000});
  assert.equal(await page.locator('#auth-form input[name=phone]').count(),0);
  await page.locator('#auth-form input[name=email]').fill('qa@example.invalid');
  await page.locator('#auth-form input[name=password]').fill('FixturePass123!');
  await page.locator('#auth-form button[value=signin]').click();
  await page.waitForFunction(()=>document.querySelector('#auth-status')?.textContent.includes('البريد'));
  assert.deepEqual(requests[0],{p:'/auth/v1/token',body:{email:'qa@example.invalid',password:'FixturePass123!'}});
  await page.locator('#auth-switch').click();
  assert.equal(await page.locator('#auth-form input[name=password]').getAttribute('autocomplete'),'new-password');
  await page.locator('#auth-form button[value=signup]').click();
  await page.waitForFunction(()=>document.querySelector('#auth-status')?.textContent.includes('تأكيد الحساب'));
  assert.deepEqual(requests[1],{p:'/auth/v1/signup',body:{email:'qa@example.invalid',password:'FixturePass123!'}});
  await page.locator('a[href="#recover"]').click();
  await page.locator('#recover-form input[name=email]').waitFor();
  assert.equal(await page.locator('#phone-recovery-form').count(),0);
  await page.locator('#recover-form input[name=email]').fill('qa@example.invalid');
  // Local HTTP cannot send recovery links by design; verify the correct UI without mail.
  console.log('PASS '+role+' email login/signup payload and email recovery form');
  if(role!=='control'){
    successfulLogin=true;
    await page.goto(origin+'/'+entry+'#account');
    await page.locator('#auth-form input[name=email]').fill('qa@example.invalid');
    await page.locator('#auth-form input[name=password]').fill('FixturePass123!');
    await page.locator('#auth-form button[value=signin]').click();
    await page.locator('#profile-form input[name=contact_phone]').waitFor({timeout:20000});
    await page.locator('#profile-form input[name=display_name]').fill('حساب تجريبي');
    await page.locator('#profile-form select[name=area_id]').selectOption('n1');
    await page.locator('#profile-form input[name=contact_phone]').fill('01012345678');
    await page.locator('#profile-form input[name=building_number]').fill('25');
    await page.locator('#profile-form button[type=submit]').click();
    await page.waitForFunction(()=>['#home','#mine'].includes(location.hash));
    assert.equal(savedProfile.contact_phone,'01012345678');
    assert.equal(savedProfile.building_number,'25');
    assert.equal(savedProfile.area_id,'n1');
    await page.goto(origin+'/'+entry+'#account');
    if(role==='resident'){await page.locator('.commerce-profile-fold summary').waitFor();await page.locator('.commerce-profile-fold summary').click();}
    await page.locator('#profile-form input[name=building_number]').waitFor();
    assert.equal(await page.locator('#profile-form input[name=building_number]').inputValue(),'25');
    console.log('PASS '+role+' profile completion after sign-in, save and reload');
  }
  await ctx.close();
 }
 for(const role of ['resident','business','control']){
  const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:'block'});
  const page=await ctx.newPage(),errors=[],unexpected=[];let homeFeedMode='populated',communityFail=false,unreadFixture=true,relevantFixture=false;let listingPhoto=null,listingWrites=0,adWrites=0,adDeletes=0,adTitle='',adRemoved=false;let smartFixture=false,smartRows=[],smartWrites=0,smartEvents=[];let growthRequests=[],growthWrites=0,growthConversions=0,broadcastWrites=0,broadcastPreview=0,noticeFixture=false,noticeUploads=0,noticePrefsWrites=0,noticeOpens=0;const noticeImagePath='77777777-7777-4777-8777-000000000209.png';const smartId=n=>'77777777-7777-4777-8777-'+String(n).padStart(12,'0');const smartPng='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR2cAAAAASUVORK5CYII=';const smartCampaign=(n,slot,topics,title)=>({id:smartId(n),business_id:bid,title,target_kind:'business',target_value:bid,placements:[slot],topics,keywords:[],areas:['all'],starts_at:'2026-01-01T00:00:00Z',ends_at:'2099-01-01T00:00:00Z',enabled:true,approval_status:'approved',payment_status:'confirmed',priority:50,quality:50});
  page.on('pageerror',e=>errors.push(e.message));
  await ctx.addInitScript(()=>{for(const r of ['resident','business','control'])sessionStorage.setItem('nargis-install-offer-v2:'+r,'1')});
  if(role!=='resident')await ctx.addInitScript(user=>{localStorage.setItem('nargis-session-v2',JSON.stringify({access_token:'isolated-fixture-only',refresh_token:'isolated-fixture-only',expires_at:Math.floor(Date.now()/1000)+3600,user:{id:user}}));},uid);
  // Block every non-local network request except the explicitly intercepted fixture API.
  await ctx.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  // All Supabase requests are intercepted. No real auth token, DB writes, or real account.
  await ctx.route(api+'/**',async route=>{
    const req=route.request(),u=new URL(req.url()),p=u.pathname,method=req.method();
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,DELETE,OPTIONS'};
    if(method==='OPTIONS')return route.fulfill({status:204,headers});
    let data;
    if(method==='GET'&&p==='/auth/v1/user')data={id:uid,email:'fixture@example.invalid'};
    else if(method==='GET'&&p==='/rest/v1/businesses'){if(u.searchParams.get('limit')==='6'&&homeFeedMode==='error')return route.fulfill({status:503,headers,contentType:'application/json',body:'{"message":"isolated error"}'});data=u.searchParams.get('or')?.includes('زيت')?[]:u.searchParams.get('limit')==='6'&&homeFeedMode==='empty'?[]:[smartFixture?{...business,name:'محل تكييف اختباري'}:business];}
    else if(method==='GET'&&p==='/rest/v1/profiles')data=[{id:uid,display_name:'حساب تجريبي',contact_phone:'01012345678',area_id:'n1',building_number:'25'}];
    else if(method==='GET'&&p==='/rest/v1/rpc/business_rating_summaries')data=[{business_id:bid,average_stars:4.5,rating_count:2}];
    else if(method==='POST'&&p==='/rest/v1/rpc/business_rating_feedback')data=[{business_id:bid,business_name:business.name,stars:4,reason:'سبب خاص لا يظهر للجمهور',updated_at:business.created_at}];
    else if(method==='GET'&&p==='/rest/v1/catalog_items')data=smartFixture&&u.searchParams.get('or')?.includes('التكييف')?Array.from({length:4},(_,i)=>({...item,id:smartId(40+i),name:'تكييف اختباري '+i,businesses:business})):relevantFixture&&u.searchParams.get('business_id')?.startsWith('in.')?[{...item,name:'زيت'}]:u.searchParams.get('or')?.includes('زيت')?[{...item,name:'زيت',businesses:business}]:[item];
    else if(method==='GET'&&p==='/rest/v1/offers')data=u.searchParams.get('or')?.includes('زيت')?[]:[offer];
    else if(method==='GET'&&p==='/rest/v1/favorites')data=[];
    else if(method==='GET'&&p==='/rest/v1/categories')data=[{id:'shops',name:'محلات',business_enabled:true},{id:'services',name:'خدمات',business_enabled:true}];
    else if(method==='GET'&&p==='/rest/v1/ad_trial_policy_v2')data=[{enabled:false,duration_days:null,max_awards:null}];
    else if(method==='GET'&&p==='/rest/v1/ad_packages_v1')data=[{id:'reach',title:'انتشار',placements:['A01','A02','A03'],duration_days:7,price:null,enabled:true},{id:'target',title:'استهداف',placements:['A04','A05'],duration_days:7,price:null,enabled:true},{id:'plus',title:'انتشار بلس',placements:['A01','A04'],duration_days:7,price:null,enabled:true}];
    else if(method==='GET'&&p==='/rest/v1/ad_requests_v1')data=growthRequests;
    else if(method==='POST'&&p==='/rest/v1/ad_requests_v1'&&role==='business'){const body=req.postDataJSON();assert.equal(body.business_id,bid);assert.equal(body.package_id,'target');assert.equal(body.needs_design,true);assert.equal(body.status,undefined);growthRequests=[{...body,id:smartId(201),status:'pending',created_at:business.created_at}];growthWrites++;data=growthRequests;}
    else if(method==='POST'&&p==='/rest/v1/rpc/merchant_ad_campaigns_v1'&&role==='business')data=[];
    else if(method==='POST'&&p==='/rest/v1/rpc/merchant_demand_v2'&&role==='business')data={days:30,area_requests:2,matching_requests:1,catalog_items:1,source:'published_requests'};
    else if(method==='POST'&&p==='/rest/v1/rpc/merchant_search_interest_v2'&&role==='business')data={days:30,topics:[{topic:'ac',searches:8}],catalog_names:['تكييف']};
    else if(method==='GET'&&p==='/rest/v1/rpc/ad_delivery_load_v2')data=[];
    else if(method==='POST'&&p==='/rest/v1/rpc/record_search_interest_v2'&&role==='resident'){const body=req.postDataJSON();assert.deepEqual(Object.keys(body).sort(),['p_area','p_session','p_topics']);assert.ok(Array.isArray(body.p_topics));data=true;}
    else if(method==='POST'&&p==='/rest/v1/rpc/convert_ad_request_v2'&&role==='control'){const body=req.postDataJSON();assert.equal(body.p_request,smartId(204));assert.ok(body.p_topics.includes('ac'));growthConversions++;growthRequests=growthRequests.map(x=>({...x,status:'linked',campaign_id:smartId(205)}));data=smartId(205);}
    else if(method==='POST'&&p==='/rest/v1/rpc/notice_permissions_read_v2'&&role==='control')data={can_send:true,can_manage:true,members:[{id:uid,name:'مسؤول الاختبار',can_send:true,can_manage:true}]};
    else if(method==='POST'&&p==='/rest/v1/rpc/reserve_notice_image_v2'&&role==='control'){assert.equal(req.postDataJSON().p_mime,'image/png');data=noticeImagePath;}
    else if(method==='POST'&&p==='/storage/v1/object/nargis-notice-images-v2/'+noticeImagePath&&role==='control'){assert.equal(req.headers()['content-type'],'image/png');assert.equal(req.headers()['x-upsert'],'false');assert.ok(req.postDataBuffer()?.length>0);noticeUploads++;data={Key:'nargis-notice-images-v2/'+noticeImagePath};}
    else if(method==='GET'&&p==='/storage/v1/object/public/nargis-notice-images-v2/'+noticeImagePath)return route.fulfill({status:200,headers,contentType:'image/png',body:Buffer.from(smartPng,'base64')});
    else if(method==='POST'&&p==='/rest/v1/rpc/save_notice_preferences_v2'&&role==='resident'){assert.deepEqual(req.postDataJSON(),{p_role:'resident',p_enabled:true,p_categories:['shops']});noticePrefsWrites++;data=true;}
    else if(method==='POST'&&p==='/rest/v1/rpc/open_smart_notice_v2'&&role==='resident'){assert.deepEqual(req.postDataJSON(),{p_id:smartId(203),p_role:'resident'});noticeOpens++;data=true;}
    else if(method==='GET'&&p==='/rest/v1/notice_preferences_v2')data=[];
    else if(method==='GET'&&p==='/rest/v1/smart_broadcasts_v1'&&role==='control')data=broadcastWrites?[{id:smartId(202),title:'اختبار إرسال معزول',body:'رسالة معزولة فقط',send_at:business.created_at,recipient_count:1,image_path:noticeImagePath,purpose:'general'}]:[];
    else if(method==='POST'&&p==='/rest/v1/rpc/broadcast_stats_v2'&&role==='control')data=[{broadcast_id:smartId(202),read_count:1,opened_count:1,push_pending:0,push_accepted:1,push_not_delivered:0,push_cancelled:0}];
    else if(method==='POST'&&p==='/rest/v1/rpc/smart_broadcast_v2'&&role==='control'){const body=req.postDataJSON();assert.equal(body.p_audience,'business');assert.equal(body.p_area,'n1');if(body.p_preview)broadcastPreview++;else{assert.equal(body.p_title,'اختبار إرسال معزول');assert.equal(body.p_image_path,noticeImagePath);assert.equal(body.p_purpose,'general');assert.equal(noticeUploads,1);broadcastWrites++;}data={people:1,recipients:1,id:smartId(202)};}
    else if(method==='GET'&&p==='/rest/v1/smart_notice_inbox_v1')data=noticeFixture?[{id:smartId(203),title:'إشعار معزول',body:'رسالة اختبار',destination:'#notices',image_path:noticeImagePath,sound:true,available_at:business.created_at,is_read:false}]:[];
    else if(method==='GET'&&p==='/rest/v1/account_notices')data=unreadFixture?[{id:1,is_read:false,entity_type:'catalog_items',entity_id:iid,new_status:'approved',created_at:business.created_at}]:[];
    else if(method==='GET'&&['/rest/v1/moderation_appeals','/rest/v1/account_requests'].includes(p))data=[];
    else if(method==='POST'&&p==='/rest/v1/rpc/my_account_control'&&(role!=='resident'||noticeFixture)){assert.equal(req.headers().authorization,'Bearer isolated-fixture-only');assert.deepEqual(req.postDataJSON(),{});data=[];}
    else if(method==='POST'&&p==='/rest/v1/rpc/v5_admin_access_status')data='admin';
    else if(method==='GET'&&p==='/rest/v1/admin_members')data=role==='control'?[{user_id:uid}]:[];
    else if(method==='GET'&&p==='/rest/v1/business_subcategories'){const rows=[{id:'44444444-4444-4444-8444-444444444444',name:'ألبان وأجبان',category_id:'shops',enabled:true},{id:'55555555-5555-4555-8555-555555555555',name:'سوبر ماركت',category_id:'shops',enabled:true}];const id=u.searchParams.get('id');data=id?rows.filter(x=>id==='eq.'+x.id):rows;}
    else if(method==='GET'&&p==='/rest/v1/business_verifications')data=[{business_id:bid,status:'pending',review_revision:1,created_at:business.created_at}];
    else if(method==='GET'&&p==='/rest/v1/reports')data=[{id:iid,business_id:bid,reason:'بلاغ اختباري',status:'pending',review_revision:1,created_at:business.created_at}];
    else if(method==='GET'&&p==='/rest/v1/entity_photos')data=[];
    else if(p==='/rest/v1/listing_photos_v5'&&method==='GET')data=listingPhoto&&u.searchParams.get('catalog_id')==='eq.'+iid?[listingPhoto]:[];
    else if(p==='/rest/v1/listing_photos_v5'&&method==='POST'&&role==='business'){const body=req.postDataJSON();assert.equal(body.catalog_id,iid);assert.match(body.image_b64,/^\/9j\//);listingPhoto={id:'88888888-8888-4888-8888-888888888888',...body,status:'approved',review_revision:1};listingWrites++;data=[listingPhoto];}

    else if(method==='GET'&&p==='/rest/v1/ad_campaigns_v1'){if(role!=='control')assert.ok(u.searchParams.get('placements')?.startsWith('ov.{'));assert.equal(u.searchParams.has('q'),false);data=role==='control'?smartRows:smartFixture?smartRows.filter(r=>r.placements.some(id=>u.searchParams.get('placements').includes(id))):[];}
    else if(method==='GET'&&p==='/rest/v1/ad_creatives_v1')data=[{media_type:'image/png',media_b64:smartPng}];
    else if(method==='POST'&&p==='/rest/v1/rpc/record_smart_ad_v1'){const body=req.postDataJSON();assert.deepEqual(Object.keys(body).sort(),['p_campaign_id','p_event','p_placement','p_session']);assert.ok(smartRows.some(r=>r.id===body.p_campaign_id&&r.placements.includes(body.p_placement)));smartEvents.push(body);data=true;}
    else if(method==='POST'&&p==='/rest/v1/rpc/save_smart_ad_v1'&&role==='control'){const body=req.postDataJSON();assert.equal(body.p_campaign.payment_status,undefined);assert.equal(body.p_booking.status,'confirmed');assert.equal(body.p_booking.received_amount,body.p_booking.agreed_amount);assert.match(body.p_creative.media_b64,/^[A-Za-z0-9+/]+=*$/);const id=smartId(99);smartRows=[{...body.p_campaign,id,payment_status:'confirmed',ad_bookings_v1:body.p_booking,ad_creatives_v1:{media_type:body.p_creative.media_type}}];smartWrites++;data=id;}
    else if(method==='POST'&&p==='/rest/v1/rpc/ad_admin_summary_v1'&&role==='control')data=[];
    else if(method==='GET'&&p==='/rest/v1/home_ad_slots'){const ads=[{slot:1,title:'إعلان عرض اختباري',media_type:'image/png',target_kind:'offer',target_value:offer.id,enabled:true,starts_at:'2026-12-01T00:00:00Z',ends_at:'2099-01-01T00:00:00Z'},{slot:2,title:'إعلان منتج اختباري',media_type:'image/png',target_kind:'product',target_value:iid,enabled:true,starts_at:'2026-12-01T00:00:00Z',ends_at:'2099-01-01T00:00:00Z'}];if(adTitle)ads[0].title=adTitle;if(adRemoved)ads.shift();data=u.searchParams.has('slot')?[{media_type:'image/png',media_b64:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR2cAAAAASUVORK5CYII='}]:ads;}
    else if(method==='PATCH'&&p==='/rest/v1/home_ad_slots'&&role==='control'){assert.equal(u.searchParams.get('slot'),'eq.1');adTitle=req.postDataJSON().title;adWrites++;data=[{slot:1,title:adTitle}];}
    else if(method==='DELETE'&&p==='/rest/v1/home_ad_slots'&&role==='control'){assert.equal(u.searchParams.get('slot'),'eq.1');adDeletes++;adRemoved=true;data=[{slot:1}];}
    else if(method==='GET'&&p==='/rest/v1/loyalty_programs')data=[];
    else if(method==='GET'&&p==='/rest/v1/business_availability')data=[{state:'available',expires_at:new Date(Date.now()+3600000).toISOString()}];
    else if(method==='GET'&&p==='/rest/v1/request_replies')data=[];
    else if(method==='GET'&&p==='/rest/v1/community_posts'){if(relevantFixture&&u.searchParams.has('author_id')&&u.searchParams.has('created_at'))return route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify([{id:iid,kind:'request',area_id:'n1',title:'محتاج زيت',description:'طلب اختباري',created_at:new Date().toISOString(),expires_at:new Date(Date.now()+3600000).toISOString()}])});if(communityFail)return route.fulfill({status:503,headers,contentType:'application/json',body:'{}'});const filter=u.searchParams.get('kind')||'';const kind=filter==='in.(urgent_service)'?'urgent_service':['request','used','news','lost','urgent_service','job','initiative'].find(k=>filter.includes(k))||'request';if(smartFixture&&['used','request','urgent_service'].includes(kind)){data=Array.from({length:4},(_,i)=>({id:smartId(60+i),kind,area_id:'n1',title:'محتاج تكييف '+i,description:'اختبار معزول',status:'approved',closed:false,created_at:business.created_at,expires_at:new Date(Date.now()+86400000).toISOString()}));}else data=[{id:iid,kind,area_id:'n1',title:'منشور اختباري معزول',description:'بيانات واجهة للاختبار فقط',price:kind==='used'?350:null,status:'approved',closed:false,created_at:business.created_at,expires_at:new Date(Date.now()+86400000).toISOString()}];}
    else if(method==='POST'&&p==='/rest/v1/rpc/admin_queue_counts')data=[{entity_type:'business_verifications',total:1},{entity_type:'reports',total:1}];
    else if(method==='POST'&&p==='/rest/v1/rpc/merchant_metrics')data=[];
    else if(method==='POST'&&p==='/rest/v1/rpc/admin_accounts')data=[];
    else {unexpected.push(method+' '+p);return route.fulfill({status:403,headers,body:'{}'});}
    return route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify(data)});
  });
  const entry=role==='resident'?'index.html':role+'.html';
  const go=async(hash,selector)=>{await page.goto(origin+'/'+entry+'#'+hash);await page.locator('.app-splash').waitFor({state:'detached',timeout:20000});await page.locator(selector).first().waitFor({timeout:12000});};
  const shot=async(name)=>{assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'overflow '+name);await page.screenshot({path:'inner-evidence/'+name+'.png',fullPage:true,animations:'disabled'});};
  let releaseRuntime;const gate=new Promise(resolve=>{releaseRuntime=resolve});const initialRequests=[];page.on('request',req=>initialRequests.push(new URL(req.url()).pathname));const hold=async route=>{await gate;await route.continue()};await page.route(/\/legacy-runtime\.js(?:\?.*)?$/,hold);
  const initialRoute=role==='resident'?'home':role==='business'?'mine':'admin-center';
  await page.goto(origin+'/'+entry+'#'+initialRoute,{waitUntil:'commit'});
  try{await page.locator('#boot-splash').waitFor({state:'visible',timeout:10000});await page.locator('#root').waitFor({state:'attached'});assert.equal(await page.locator('#root').isVisible(),false);assert.equal(await page.locator('#main').isVisible(),false);assert.equal(await page.locator('#boot-splash .boot-mark svg').count(),1);assert.equal(await page.locator('#boot-splash .boot-mark img').count(),0);assert.equal(await page.locator('#boot-splash .boot-petal').count(),6);assert.ok(await page.locator('#boot-splash .boot-petal').evaluateAll(nodes=>nodes.every(node=>node.getAnimations().every(a=>a.effect.getTiming().iterations!==Infinity))),'removed perpetual petal rotation');await page.screenshot({path:'inner-evidence/'+role+'-splash.png',animations:'disabled'});}finally{releaseRuntime();}
  await page.locator('#boot-splash').waitFor({state:'detached',timeout:20000});await page.unroute(/\/legacy-runtime\.js(?:\?.*)?$/,hold);
  assert.equal(await page.locator('body[data-booting]').count(),0);assert.equal(initialRequests.filter(x=>x.endsWith('/legacy-runtime.js')).length,1);assert.equal(initialRequests.filter(x=>/\/(backend|app|n02|n03|n04|n05|n06|n07|demo|n09|n12|n13|n14|n15|n16|reference-ui|video-ui05|n29-roles)\.js$/.test(x)).length,0);console.log('PASS '+role+' native splash before runtime; one legacy runtime request');
  for(const r of ['business','control'])assert.equal(initialRequests.filter(x=>x.endsWith('/legacy-'+r+'.js')).length,r===role?1:0,role+' role runtime '+r);
  console.log('PASS V7 '+role+' only its own legacy role runtime requested');
  const lazyPaths=JSON.parse(fs.readFileSync('dist/sw.js','utf8').match(/const LAZY_CHUNKS=(\[[^;]*\]);/)[1]).map(x=>x.replace(/^\./,''));
  assert.ok(lazyPaths.length>=5);
  assert.equal(initialRequests.filter(x=>lazyPaths.includes(x)).length,0,role+' eagerly loaded restricted route chunk');
  console.log('PASS V6 '+role+' initial page deferred restricted route chunks');
  assert.ok(await page.evaluate(()=>performance.getEntriesByName('nargis-boot-visible')[0].startTime-performance.getEntriesByName('nargis-boot-started')[0].startTime>=1450),'original flower intro minimum duration');
  let releaseReload;const reloadGate=new Promise(resolve=>{releaseReload=resolve});const holdReload=async route=>{await reloadGate;await route.continue()};await page.route(/\/legacy-runtime\.js(?:\?.*)?$/,holdReload);await page.reload({waitUntil:'commit'});
  try{await page.locator('#boot-resume').waitFor({state:'visible',timeout:10000});assert.equal(await page.locator('#boot-splash').isVisible(),false);assert.equal(await page.locator('html').getAttribute('data-launch'),'resume');await page.locator('#boot-resume .resume-shell').waitFor({state:'visible'});assert.equal(await page.locator('#boot-resume img').count(),0);assert.equal(await page.locator('#boot-resume .resume-track').evaluate(el=>getComputedStyle(el).height),'3px');await page.screenshot({path:'inner-evidence/'+role+'-refresh.png',animations:'disabled'});}finally{releaseReload();}
  await page.locator('#boot-resume').waitFor({state:'detached',timeout:20000});await page.unroute(/\/legacy-runtime\.js(?:\?.*)?$/,holdReload);assert.equal(await page.locator('#boot-splash').count(),0);console.log('PASS '+role+' 1500ms original flower intro and lightweight skeleton refresh');
  if(role==='resident'){
   await page.locator('#video-menu').click();
   const menu=page.locator('.video-menu-sheet[open]');
   await menu.waitFor();
   assert.equal(await menu.locator('a[href="#mine"],a[href="#business/new"],a[href="#admin-center"]').count(),0);
   await menu.locator('[data-close]').click();
   await menu.waitFor({state:'detached'});
   console.log('PASS resident menu has no merchant or control entries');
  }

  await page.setViewportSize({width:360,height:800});
  await page.emulateMedia({reducedMotion:'reduce'});
  assert.equal(await page.locator('#ref-header a[href="#account"]').count(),0,role+' duplicate account header');
  assert.equal(await page.locator('#nav a[href="#account"]').count(),1,role+' account remains reachable');
  if(role==='resident'){
   assert.equal(await page.locator('#ref-head-actions a[href="#notices"]').count(),1);
   assert.equal(await page.locator('.region-copy small').innerText(),'منطقتك');assert.ok(await page.locator('#ref-header .region').evaluate(e=>e.getBoundingClientRect().height>=51));assert.equal(await page.locator('#region').evaluate(e=>getComputedStyle(e).appearance),'none');
   assert.equal(await page.locator('#region').evaluate(e=>getComputedStyle(e).textAlign),'center');assert.equal(await page.locator('#region').evaluate(e=>getComputedStyle(e).fontWeight),'900');assert.equal(await page.locator('.region-copy small').evaluate(e=>getComputedStyle(e).textAlign),'center');
   assert.equal(await page.locator('.resident-search input').getAttribute('placeholder'),'بتدور على محل أو خدمة؟');
   assert.equal(await page.locator('.resident-offer-link .resident-offer-action').innerText(),'استكشف منطقتك ←');assert.equal(await page.locator('.resident-offer-link .resident-offer-copy strong').innerText(),'أقرب مما تتخيل');
   assert.ok(await page.locator('.resident-offer-link').evaluate(el=>{const c=el.querySelector('.resident-offer-copy').getBoundingClientRect(),b=el.querySelector('.resident-offer-action').getBoundingClientRect(),r=el.getBoundingClientRect();return c.bottom<=b.top+1&&b.bottom<=r.bottom+1;}),'banner copy overlaps action at 360px');
   for(const control of await page.locator('#ref-head-actions :is(a,button)').all())assert.ok(await control.evaluate(e=>{const r=e.getBoundingClientRect();return r.width>=44&&r.height>=44;}),'header touch target');
  }else{
   assert.equal(await page.locator('#ref-head-actions').isVisible(),true);await page.locator('#ref-header .v51-unread-dot').waitFor();assert.equal(await page.locator('#nav a[href="#notices"]').count(),0);const left=await page.locator('#ref-header .v51-bell').boundingBox(),brand=await page.locator('#ref-header .brand').boundingBox();assert.ok(left.x<brand.x,'bell left of brand');if(role==='business'){unreadFixture=false;await page.evaluate(()=>window.dispatchEvent(new Event('nargis-notices-changed')));await page.locator('.v51-unread-dot').waitFor({state:'detached'});}
   await page.evaluate(()=>window.nargisSuccessV51('تم حفظ الاختبار'));await page.locator('.v51-feedback').getByText('تم حفظ الاختبار').waitFor();await page.locator('.v51-feedback button').click();
   assert.equal(await page.locator('.role-home-brand img').evaluate(e=>getComputedStyle(e).objectFit),'contain');
   for(const el of await page.locator('.role-home-brand :is(small,b)').all()){
    const ratio=await el.evaluate(node=>{const rgb=x=>(x.match(/\d+(?:\.\d+)?/g)||[]).slice(0,3).map(Number);const lum=x=>x.map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);const c=lum(rgb(getComputedStyle(node).color)),bg=lum(rgb(getComputedStyle(node.closest('.role-home-brand')).backgroundColor));return (Math.max(c,bg)+.05)/(Math.min(c,bg)+.05)});
    assert.ok(ratio>=4.5,role+' role label contrast '+ratio);
   }
  }
  console.log('PASS '+role+' uncluttered header, account access and role artwork');

  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'narrow viewport '+role);
  if(role==='resident'){
   await page.locator('.home-ad-frame').waitFor();
   await page.locator('.ad-pause').waitFor({state:'detached'});
   await page.locator('.ad-controls button[aria-label="الإعلان 2"]').click();
   assert.equal(await page.locator('.ad-controls button[aria-label="الإعلان 2"]').getAttribute('aria-pressed'),'true');
  }
  const primarySurface=page.locator(role==='resident'?'.resident-home':'.role-home');
  await primarySurface.waitFor();
  assert.ok(await primarySurface.evaluate(el=>el.getBoundingClientRect().width<=innerWidth+2));
  await page.setViewportSize({width:320,height:760});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'320px overflow '+role);
  await shot(role+'-320-reduced-motion');
  await page.setViewportSize({width:360,height:800});
  await shot(role+'-360-reduced-motion');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.setViewportSize({width:390,height:844});
  console.log('PASS '+role+' 360px layout and reduced-motion mode');
  if(role==='resident'){
   await page.locator('.community-hub').waitFor();
   await page.locator('.resident-featured .resident-business-card').waitFor();
   assert.equal(await page.locator('.resident-featured h2').innerText(),'محلات قريبة منك');
   assert.equal(await page.locator('.resident-featured .resident-business-copy').getAttribute('href'),'#store/'+bid);
   await shot('discover-populated-fixture');
   for(const mode of ['empty','error','populated']){
    homeFeedMode=mode;
    const response=page.waitForResponse(r=>{const u=new URL(r.url());return u.pathname==='/rest/v1/businesses'&&u.searchParams.get('limit')==='6'});
    await page.evaluate(()=>window.dispatchEvent(new Event('nargis-demo-change')));
    await response;
    if(mode==='populated'){await page.locator('.resident-featured .resident-business-card').waitFor();}else{await page.locator('.resident-featured').waitFor({state:'detached'});assert.equal(await page.locator('.resident-featured').count(),0);await shot('discover-'+mode+'-fixture');}
   }
   console.log('PASS discover section hidden when empty or unavailable and visible with real-feed fixture');
   await page.emulateMedia({reducedMotion:'reduce'});
   let releaseDirectory;const directoryGate=new Promise(resolve=>{releaseDirectory=resolve});
   const holdDirectory=async route=>{await directoryGate;await route.fallback()};
   await page.route('**/rest/v1/businesses?**',holdDirectory);
   try{
    await page.goto(origin+'/'+entry+'#directory-ui');
    const placeholder=page.locator('.directory-result-grid .ux-content-skeleton').first();
    await placeholder.waitFor({timeout:10000});
    assert.equal(await placeholder.locator('.ux-skeleton-media').evaluate(el=>getComputedStyle(el).animationName),'none');
    assert.ok(await placeholder.locator('.ux-skeleton-media').evaluate(el=>el.getBoundingClientRect().height>0));
    await shot('directory-content-shaped-loading');
   }finally{releaseDirectory();await page.unroute('**/rest/v1/businesses?**',holdDirectory);}
   const filterTrigger=page.getByRole('button',{name:'تصفية النتائج',exact:true});await filterTrigger.waitFor();assert.equal(await page.locator('.directory-filter-rail').count(),0);
   await filterTrigger.click();
   const specialtySheet=page.locator('.commerce-filter-sheet[open]');await specialtySheet.waitFor();
   assert.equal(await specialtySheet.locator('.commerce-filter-grid button').count(),10);
   assert.equal(await specialtySheet.locator('.commerce-filter-grid small').count(),0);
   assert.equal(await specialtySheet.getByRole('searchbox').count(),0);
   await page.screenshot({path:'inner-evidence/resident-v4-filters.png',animations:'disabled'});
   await specialtySheet.getByRole('button',{name:'تخصص آخر',exact:true}).click();
   await specialtySheet.getByRole('searchbox',{name:'بحث التخصصات'}).fill('البان');
   await specialtySheet.getByRole('button',{name:/ألبان وأجبان/}).waitFor();
   await specialtySheet.getByRole('button',{name:/ألبان وأجبان/}).click();
   assert.equal(await specialtySheet.isVisible(),true);
   await specialtySheet.getByRole('button',{name:'تطبيق الفلاتر'}).click();
   await specialtySheet.waitFor({state:'hidden'});
   assert.match(await filterTrigger.innerText(),/ألبان وأجبان/);
   await filterTrigger.click();await specialtySheet.waitFor();
   await specialtySheet.getByRole('button',{name:'إعادة تعيين'}).click();
   await specialtySheet.getByRole('button',{name:'تطبيق الفلاتر'}).click();await specialtySheet.waitFor({state:'hidden'});
   await filterTrigger.click();await specialtySheet.waitFor();
   await specialtySheet.getByRole('button',{name:'تخصص آخر',exact:true}).click();
   await specialtySheet.getByRole('searchbox',{name:'بحث التخصصات'}).fill('غير موجود 123');
   await specialtySheet.getByText('مفيش تخصص مطابق، جرّب كلمة تانية.').waitFor();
   await specialtySheet.getByRole('button',{name:'إغلاق',exact:true}).click();
   await specialtySheet.waitFor({state:'hidden'});
   await page.locator('.directory-result-grid .lock-business-card').first().waitFor({timeout:12000});
   assert.equal(await page.locator('.lock-card-cover').first().evaluate(el=>getComputedStyle(el).borderRadius),'16px');
   await shot('directory-premium-ready');
   await page.getByRole('searchbox',{name:'ابحث عن نشاط أو منتج أو خدمة'}).fill('زيت');await page.locator('.v51-search-results').getByRole('link',{name:'زيت',exact:true}).waitFor();await page.locator('.v51-search-results').getByRole('link',{name:/متوفر لدى نشاط اختباري معزول/}).waitFor();assert.equal(await page.locator('.directory-result-grid .lock-business-card').count(),1);await shot('resident-v51-oil-search');console.log('PASS V5.1 product-only query returns both product and matching business');await page.getByRole('searchbox',{name:'ابحث عن نشاط أو منتج أو خدمة'}).fill('');
   await page.emulateMedia({reducedMotion:'no-preference'});
   await go('home','.community-hub');
   console.log('PASS directory shaped loading, reduced motion and full-card media radius');

   await page.locator('.home-ad-frame').waitFor();await page.locator('.ad-controls button[aria-label="الإعلان 2"]').click();await page.locator('.home-ad-frame').click();await page.locator('.listing-panel').waitFor();assert.equal(new URL(page.url()).hash,'#listing/product/'+iid);await page.locator('.listing-detail .form-back').click();await page.locator('.home-ad-frame').waitFor();await page.locator('.ad-controls button[aria-label="الإعلان 1"]').click();await page.locator('.home-ad-frame').click();await page.locator('.listing-panel').waitFor();assert.equal(new URL(page.url()).hash,'#listing/offer/'+offer.id);await go('listing/product/'+iid,'.listing-panel');assert.equal(await page.locator('.listing-panel').count(),1,'exactly one React listing surface');assert.match(await page.locator('.listing-panel h1').innerText(),/عنصر اختباري/);assert.equal(await page.locator('.ux-listing-actions .btn:not(.secondary)').count(),1);await go('listing/offer/'+offer.id,'.listing-panel');assert.equal(await page.locator('.listing-panel').count(),1,'exactly one offer surface');assert.match(await page.locator('.listing-panel h1').innerText(),/عرض اختباري/);await go('home','.community-hub');
   assert.equal(await page.locator('.resident-category-grid .commerce-art').count(),8);assert.equal(new Set(await page.locator('.resident-category-grid .commerce-art').evaluateAll(nodes=>nodes.map(e=>e.dataset.art))).size,8);for(const img of await page.locator('.resident-category-grid .commerce-art img').all()){await img.evaluate(e=>e.decode());assert.equal(await img.evaluate(e=>e.naturalWidth),320);assert.equal(await img.evaluate(e=>e.naturalHeight),128);}
   await page.locator('.community-request-hero').click();await page.locator('.community-page-hero').waitFor();
   await page.locator('.community-results article').first().waitFor();await shot('community-request-fixture');
   const assertCommunityLayout=async()=>{
    const layout=await page.evaluate(()=>{
     const hero=document.querySelector('.community-page-hero'),h=hero.querySelector('h1'),img=hero.querySelector('img'),input=document.querySelector('#community-search input'),button=document.querySelector('#community-search button'),label=document.querySelector('.community-art-label'),card=document.querySelector('.community-results article'),cover=card.querySelector('.activity-cover');
     const a=h.getBoundingClientRect(),b=img.getBoundingClientRect(),q=input.getBoundingClientRect(),t=button.getBoundingClientRect();
     return {titleColor:getComputedStyle(h).color,titleSeparated:a.left>=b.right-1||b.left>=a.right-1,searchWidth:q.width,buttonWidth:t.width,labelHeight:label?.getBoundingClientRect().height||0,coverHeight:cover?.getBoundingClientRect().height||0,cardWidth:card.getBoundingClientRect().width,gridWidth:card.parentElement.getBoundingClientRect().width};
    });
    assert.equal(layout.titleColor,'rgb(255, 255, 255)');assert.ok(layout.titleSeparated);assert.ok(layout.searchWidth>=130&&layout.buttonWidth>=60);assert.ok(layout.labelHeight<=36);assert.ok(layout.coverHeight<=180);assert.ok(layout.cardWidth>=layout.gridWidth-2);
   };
   await assertCommunityLayout();
   communityFail=true;await page.locator('#community-search button').click();await page.locator('[data-feed-retry]').waitFor();assert.equal(await page.locator('#community-results').getAttribute('aria-busy'),'false');communityFail=false;await page.locator('[data-feed-retry]').click();await page.locator('.community-results article').first().waitFor();assert.equal(await page.locator('#community-results').getAttribute('aria-busy'),'false');console.log('PASS community feed error and retry');
   for(const route of ['used','news','lost','urgent','jobs','community']){await go('home','.community-hub');await page.locator('.community-hub-grid a[href="#community/'+route+'"]').click();await page.locator('.community-page-hero').waitFor();await page.locator('.community-results article').first().waitFor();await assertCommunityLayout();await shot('community-'+route+'-fixture');}console.log('PASS all seven community discovery routes with isolated posts');
   await go('offers-ui','.resident-offers .offer-card');
   assert.match(await page.locator('.resident-offers .offer-tag').innerText(),/خصم 20%/);
   assert.equal(await page.locator('.offers-heading').evaluate(e=>getComputedStyle(e,'::after').content),'none');assert.equal(await page.locator('.resident-offers .offer-card-photo').first().evaluate(e=>Math.round(e.getBoundingClientRect().height)),120);assert.equal(await page.locator('.resident-offers .offer-card-actions .btn').first().evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(255, 223, 34)');await shot('resident-v4-offers');
   const offerResponse=page.waitForResponse(r=>{const u=new URL(r.url());return u.pathname==='/rest/v1/offers'&&(u.searchParams.get('or')||'').includes('اختباري');});
   await page.getByRole('searchbox',{name:'ابحث في العروض'}).fill('اختباري');await offerResponse;
   const categoryResponse=page.waitForResponse(r=>{const u=new URL(r.url());return u.pathname==='/rest/v1/offers'&&u.searchParams.get('businesses.category_id')==='eq.shops'});
   await page.locator('.commerce-offer-filters button').filter({hasText:'محلات'}).first().click();await categoryResponse;
   console.log('PASS V4 offers real server search, category query and derived discount');
   await go('store/'+bid,'.resident-store-item');
   assert.equal(await page.locator('.commerce-store-cover-actions button').count(),2);
   assert.equal(await page.locator('.commerce-catalog-filters button[aria-pressed=true]').innerText(),'كل الأقسام');
   assert.ok(await page.locator('.store-rating-panel').evaluate(e=>e.getBoundingClientRect().top>document.querySelector('.resident-store-items').getBoundingClientRect().bottom));
   assert.equal(await page.locator('.resident-store-item>strong').first().evaluate(e=>getComputedStyle(e).gridColumnStart),'1');await shot('resident-v4-store');
   assert.equal(await page.locator('.resident-store-item .lock-category-image').count(),1);
   assert.equal(await page.locator('.resident-store-actions a[href^="tel:"]').count(),1);
   assert.equal(await page.locator('.resident-store-actions a[href^="https://wa.me/"]').count(),1);
   assert.match(await page.locator('.lock-availability').innerText(),/متاح حسب آخر تحديث/);
   await page.locator('.store-rating-panel .rating-summary').waitFor();
   assert.match(await page.locator('.store-rating-panel .rating-summary').innerText(),/4.5/);
   await page.locator('.rating-action').click();
   await page.locator('.rating-picker input[value="4"]').check();
   await page.locator('.rating-form textarea').fill('سبب اختبار خاص');
   await page.locator('.rating-form button[type="submit"],.rating-form button.btn').click();
   await page.locator('.rating-message a[href="#account"]').waitFor();
   assert.equal(await page.getByText('سبب خاص لا يظهر للجمهور',{exact:true}).count(),0);
   await shot('resident-store-rating-fixture');
   await shot('resident-store-fixture');
   console.log('PASS isolated resident store, items, offers and contact link rendering');
   await go('post/'+iid,'#main h1');
   assert.equal(await page.locator('#reply-form').count(),0);

  }else if(role==='business'){
   relevantFixture=true;await go('notices','.v52-relevant');await page.locator('.v52-relevant').getByText('طلب مناسب لنشاطك: محتاج زيت',{exact:true}).waitFor();await page.locator('.v52-relevant').getByText('قد تستطيع توفير: زيت',{exact:true}).waitFor();await page.locator('.v51-unread-dot').waitFor();await shot('business-v52-relevant-notices');await page.locator('[data-relevant-read]').click();await page.locator('.v52-relevant .tag').getByText('مقروء',{exact:true}).waitFor();await page.locator('.v51-unread-dot').waitFor({state:'detached'});console.log('PASS V5.2 merchant relevant request, visible alert and local read state');relevantFixture=false;
   await go('business/new','.business-form-card');
   assert.equal(await page.locator('.lock-form-section').count(),3);
   await page.locator('input[name=name]').fill('اسم اختبار واجهة');
   await page.locator('textarea[name=description]').fill('وصف اختبار واجهة');
   await page.locator('.business-next').click();
   await page.locator('[data-step="2"]').waitFor({state:'visible'});
   assert.equal(await page.locator('details.ux-fold').evaluate(e=>e.open),false);
   await page.locator('details.ux-fold summary').click();
   assert.equal(await page.locator('details.ux-fold').evaluate(e=>e.open),true);
   await page.locator('details.ux-fold summary').click();
   assert.ok(await page.locator('.business-submit').evaluate(e=>e.getBoundingClientRect().height>=48));
   assert.match(await page.locator('.business-submit').evaluate(e=>getComputedStyle(e).backgroundImage),/linear-gradient/);assert.equal(await page.locator('.business-submit').evaluate(e=>getComputedStyle(e).borderRadius),'99px');
   await shot('business-form-step2-fixture');
   await page.locator('.business-prev').click();
   await page.locator('input[name=name]').fill('اسم اختبار واجهة');
   await page.locator('textarea[name=description]').fill('وصف اختبار واجهة');
   assert.equal(await page.locator('input[name=name]').inputValue(),'اسم اختبار واجهة');
   await shot('business-form-fixture');
   await go('manage/'+bid,'.managed-item');
   assert.equal(await page.locator('.managed-item .lock-category-image').count(),2);
   assert.equal(await page.locator('.lock-tools-grid a').count(),5);
   assert.equal(await page.locator('.business-manage-heading').evaluate(e=>getComputedStyle(e).display),'grid');await shot('business-manage-fixture');
   await page.locator('.lock-tools-grid a[href^="#business-life/"]').click();
   await page.locator('#availability-form12').waitFor({timeout:10000});
   assert.equal(await page.locator('#hours-form14').count(),1);
   await page.waitForFunction(()=>document.querySelector('#availability12')?.textContent?.includes('متاح حسب آخر تحديث'));
   await shot('business-life-fixture');
   await go('manage/'+bid,'.lock-tools');
   await page.locator('.lock-tools-grid a[href^="#merchant-inbox/"]').click();
   await page.locator('#main h1').filter({hasText:'ردود'}).waitFor({timeout:10000});
   await shot('business-inbox-fixture');
   await page.locator('#main a[href="#category/requests"]').click();
   await page.locator('#community-results article').first().waitFor({timeout:10000});
   assert.equal(await page.locator('#main a[href^="#new-post/"]').count(),0);
   await page.locator('#community-results a[href^="#post/"]').first().click();
   await page.locator('#reply-form').waitFor({timeout:10000});
   assert.equal(await page.locator('#main a[href="#my-posts"]').count(),0);
   await shot('business-request-reply-fixture');
   await go('merchant-inbox/'+bid+'/0','#main h1');
   await page.locator('#main a[href="#category/urgent"]').click();
   await page.locator('#community-results article').first().waitFor({timeout:10000});
   assert.equal(await page.locator('#main a[href^="#new-post/"]').count(),0);
   console.log('PASS business request and urgent feed links, role-specific reply form');

   await go('manage/'+bid,'.lock-tools');
   await page.locator('.lock-tools-grid a[href^="#photo/business/"]').click();
   await page.locator('#photo-form').waitFor({timeout:10000});
   await shot('business-photo-fixture');
   await go('item/catalog_items/'+bid,'.business-form-card');
   await shot('business-product-fixture');
   await go('item/catalog_items/'+bid+'/'+iid,'.listing-photo-editor-v5');
   const upload=page.locator('.listing-photo-editor-v5 input[type=file]');
   await upload.waitFor();
   await upload.setInputFiles({name:'fixture.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR2cAAAAASUVORK5CYII=','base64')});
   await page.locator('.listing-photo-preview-v5').waitFor();
   await page.locator('.listing-photo-editor-v5 button').click();
   await page.waitForFunction(()=>document.querySelector('.listing-photo-editor-v5')?.textContent.includes('تم حفظ الصورة.'));
   await page.locator('.v51-feedback').getByText('تم حفظ الصورة',{exact:true}).waitFor();
   assert.equal(listingWrites,1);
   await go('manage/'+bid,'.lock-tools');
   await page.locator('.managed-item .listing-photo-v5 img').first().waitFor();
   console.log('PASS V5 merchant listing image upload, compression and separate image rendering');
   await shot('business-listing-photo-fixture');
   await go('item/offers/'+bid,'.business-form-card');
   await page.locator('.v5-offer-period button').filter({hasText:'3 أيام'}).click();
   const dates=await page.locator('input[type=datetime-local]').evaluateAll(nodes=>nodes.map(node=>new Date(node.value).getTime()));
   assert.equal(dates.length,2);assert.ok(Math.abs(dates[1]-dates[0]-3*86400000)<=3600000,'offer duration preset');
   const prices=page.locator('.business-form-card input[type=number]');await prices.nth(0).fill('75');await prices.nth(1).fill('100');
   assert.match(await page.locator('.v5-offer-period [role=status]').innerText(),/25/);
   assert.equal(await page.locator('.business-submit').innerText(),'نشر الآن');
   console.log('PASS V5 offer presets, discount preview, publish CTA');
   await shot('business-offer-fixture');
   await go('rating-feedback/'+bid,'.rating-feedback-card');
   assert.match(await page.locator('.rating-feedback-card').innerText(),/سبب خاص لا يظهر للجمهور/);
   await shot('business-private-rating-fixture');
   console.log('PASS isolated business form, manage, catalog, offer and private rating routes');
  }else{
   await go('admin-center','.control-queue-grid');
   for(const [name,hash,selector] of [['verification','moderate/business_verifications/pending/0','a[href^="#exact-review/business_verifications/"]'],['reports','moderate/reports/pending/0','a[href^="#exact-review/businesses/"]']]){
    await page.locator('.control-queue[href="#'+hash+'"]').click();
    await page.locator(selector).waitFor({timeout:10000});
    assert.equal(new URL(page.url()).hash,'#'+hash);
    if(name==='reports'){
     const decision=page.locator('[data-mod-status=resolved]').first();
     assert.equal(await decision.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(22, 101, 52)');
     assert.equal(await decision.evaluate(e=>getComputedStyle(e).color),'rgb(255, 255, 255)');
     assert.equal(await page.locator('.v5-technical-details').first().evaluate(e=>e.open),false);
     await decision.click();await page.locator('.v5-confirm-dialog[open]').waitFor();
     await page.locator('.v5-confirm-dialog button[value=cancel]').click();
     await page.locator('.v5-confirm-dialog').waitFor({state:'detached'});
     console.log('PASS V5 decision contrast, collapsed UUID, and cancellable in-app confirmation');
    }
    await shot('control-'+name+'-fixture');
    await page.goto(origin+'/'+entry+'#admin-center');await page.locator('.control-queue-grid').waitFor();
   }
   const taxonomy=page.locator('.role-home-shortcuts a[href="#taxonomy"]');
   await taxonomy.waitFor({state:'visible',timeout:12000});
   await taxonomy.click();
   await page.locator('#tax-add13').waitFor({timeout:12000});
   await shot('control-taxonomy-fixture');
   await go('ads-admin','.smart-ads-studio');await page.getByRole('button',{name:'+ حملة إعلانية جديدة',exact:true}).waitFor();await page.getByRole('button',{name:'+ حملة إعلانية جديدة',exact:true}).click();const studio=page.locator('.smart-campaign-editor');await studio.getByLabel('عنوان الإعلان',{exact:true}).fill('حملة تكييف معزولة');await studio.locator('input[type=file]').setInputFiles({name:'smart.png',mimeType:'image/png',buffer:Buffer.from(smartPng,'base64')});await studio.getByLabel('الوجهة المنشورة',{exact:true}).locator('option[value="'+bid+'"]').waitFor({state:'attached'});await studio.getByLabel('الوجهة المنشورة',{exact:true}).selectOption(bid);for(const id of ['A01','A02','A03','A04','A05','A06','A07','A08','A09','A10']){await studio.getByLabel('مساحة المعاينة',{exact:true}).selectOption(id);await studio.locator('.studio-preview-ad').getByText('إعلان ممول · '+id,{exact:true}).waitFor();assert.equal(await studio.locator('.studio-placement-preview a').count(),0);await shot('smart-preview-'+id);}console.log('PASS Smart Ads all ten inline placement previews');await studio.locator('.studio-slot-options label').filter({hasText:'A04'}).locator('input').check();await studio.getByRole('button',{name:'تكييف',exact:true}).click();await studio.getByLabel('جرّب كلمة البحث أو سياق الصفحة').fill('التكييف');await studio.getByText('مؤهل للعرض: ارتباط مباشر',{exact:true}).waitFor();await studio.getByLabel('جرّب كلمة البحث أو سياق الصفحة').fill('بيتزا');await studio.getByText('لن يظهر الإعلان لهذا السياق',{exact:true}).waitFor();await studio.locator('.studio-preview-ad img[src^="blob:"]').waitFor();assert.equal(await studio.locator('.studio-placement-preview a').count(),0);assert.equal(smartWrites,0);await shot('smart-campaign-inline-preview');await studio.getByLabel('سعر الحجز (ج.م)',{exact:true}).fill('100');await studio.getByLabel('المبلغ المحصل (ج.م)',{exact:true}).fill('100');await studio.getByLabel('حالة الحجز',{exact:true}).selectOption('confirmed');await studio.getByLabel('قرار الإدارة',{exact:true}).selectOption('approved');await studio.getByLabel('تفعيل الحملة').check();await studio.getByRole('button',{name:'حفظ الحملة',exact:true}).click();await page.locator('.studio-campaign-card').getByText('حملة تكييف معزولة',{exact:true}).waitFor();assert.equal(smartWrites,1);await shot('smart-campaign-booking-dashboard');await page.getByRole('button',{name:'الإعلانات السابقة',exact:true}).click();await page.locator('.ad-editor').first().waitFor();assert.equal(await page.locator('.ad-editor').count(),3);await shot('admin-ads-fixture');
   const editor=page.locator('.ad-editor').first();await editor.locator('select').nth(1).locator('option[value="'+offer.id+'"]').waitFor({state:'attached'});assert.equal(await editor.locator('.ad-preview-target strong').innerText(),await editor.locator('select').nth(1).locator('option:checked').innerText());assert.equal(await editor.locator('.ad-placement a').count(),0);assert.equal(await editor.locator('.ad-placement .home-ad-frame').count(),1);assert.equal(await page.locator('.ad-slot-picker button').count(),3);
   await editor.getByLabel('العنوان',{exact:true}).fill('مسودة إعلان');assert.match(await editor.locator('.ad-placement .ad-caption').innerText(),/مسودة إعلان/);
   await page.locator('.ad-slot-picker button').nth(1).click();await page.locator('.ad-slot-picker button').first().click();assert.equal(await editor.getByLabel('العنوان',{exact:true}).inputValue(),'مسودة إعلان');assert.equal(new URL(page.url()).hash,'#ads-admin');assert.equal(ctx.pages().length,1);assert.equal(adWrites,0);await editor.locator('select').nth(1).locator('option[value="'+offer.id+'"]').waitFor({state:'attached'});
   await editor.locator('input[type=file]').setInputFiles({name:'preview.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR2cAAAAASUVORK5CYII=','base64')});await editor.locator('.ad-placement .home-ad-frame img[src^="blob:"]').waitFor();assert.equal(await editor.locator('.ad-placement .home-ad-frame img').evaluate(e=>getComputedStyle(e).objectFit),'cover');assert.equal(adWrites,0);await shot('control-inline-ad-preview');
   await editor.getByLabel('العنوان',{exact:true}).fill('إعلان بعد التعديل');await editor.getByRole('button',{name:'حفظ',exact:true}).click();await page.locator('.v51-feedback').getByText('تم حفظ الإعلان',{exact:true}).waitFor();assert.equal(adWrites,1);await page.waitForFunction(()=>document.querySelector('.ad-editor input').value==='إعلان بعد التعديل');
   page.once('dialog',d=>d.dismiss());await editor.getByRole('button',{name:'حذف الإعلان',exact:true}).click();assert.equal(adDeletes,0);
   page.once('dialog',d=>d.accept());await editor.getByRole('button',{name:'حذف الإعلان',exact:true}).click();await page.locator('.v51-feedback').getByText('تم حذف الإعلان',{exact:true}).waitFor();assert.equal(adDeletes,1);await shot('control-v54-ad-mutations');console.log('PASS V5.4 ad save, cancel deletion, confirmed deletion and success feedback');
   await go('admin-accounts/0','#accounts-search15');await shot('control-accounts-fixture');
   await go('ratings-admin','.rating-feedback-card');
   assert.match(await page.locator('.rating-feedback-card').innerText(),/سبب خاص لا يظهر للجمهور/);
   await shot('control-private-rating-fixture');
   console.log('PASS isolated control verification, reports, account and private ratings');
  }
  if(role==='resident'){
   smartFixture=true;smartRows=[smartCampaign(1,'A01',[],'إعلان رئيسي معزول'),smartCampaign(2,'A02',[],'إعلان الأقسام معزول'),smartCampaign(3,'A03',[],'إعلان المجتمع معزول'),smartCampaign(4,'A04',['ac'],'إعلان تكييف معزول'),smartCampaign(5,'A05',['appliance'],'إعلان أجهزة معزول'),smartCampaign(6,'A04',['pizza'],'إعلان بيتزا معزول'),{...smartCampaign(7,'A06',[],'إعلان عروض معزول'),target_kind:'offer',target_value:offer.id},smartCampaign(8,'A07',['restaurant'],'إعلان مطاعم معزول'),{...smartCampaign(9,'A08',['appliance'],'إعلان مكمل معزول'),business_id:smartId(80),target_value:smartId(80)},{...smartCampaign(10,'A08',['ac'],'منافس مباشر ممنوع'),business_id:smartId(81),target_value:smartId(81)},smartCampaign(11,'A09',['ac'],'إعلان مجتمع معزول'),smartCampaign(12,'A10',['ac'],'إعلان طلب معزول')];
   await Promise.all([page.waitForResponse(r=>new URL(r.url()).pathname==='/rest/v1/rpc/record_smart_ad_v1'&&r.request().postDataJSON().p_event==='impression'&&r.request().postDataJSON().p_placement==='A01'),(async()=>{await page.goto(origin+'/'+entry+'?smart-acceptance=1#home');await page.locator('.app-splash').waitFor({state:'detached',timeout:20000});await page.locator('.smart-ad-placement[data-placement="A01"] img').waitFor({timeout:12000});await page.locator('.smart-ad-placement[data-placement="A01"]').scrollIntoViewIfNeeded();})()]);assert.equal(await page.locator('.ad-controls').count(),0);assert.equal(await page.locator('.smart-ad-placement').count(),3);assert.ok(await page.evaluate(()=>{const t=s=>document.querySelector(s).getBoundingClientRect().top;return t('.resident-search')<t('[data-placement=A01]')&&t('[data-placement=A01]')<t('.resident-offer-link')&&t('.resident-category-grid')<t('[data-placement=A02]')&&t('[data-placement=A03]')<t('.community-hub')}));await shot('smart-home-three-placements');
   await Promise.all([page.waitForResponse(r=>new URL(r.url()).pathname==='/rest/v1/rpc/record_smart_ad_v1'&&r.request().postDataJSON().p_event==='click'),page.locator('[data-placement=A01] a').click()]);await page.locator('.resident-store-hero').waitFor();
   await go('directory-ui','.directory-search');await page.getByRole('searchbox',{name:'ابحث عن نشاط أو منتج أو خدمة'}).fill('التكييف');await page.locator('[data-placement=A04] .ad-caption').getByText('إعلان تكييف معزول').waitFor();assert.equal(await page.locator('[data-placement=A04]').count(),1);await page.locator('[data-placement=A05] .ad-caption').getByText('إعلان أجهزة معزول').waitFor();assert.equal(await page.locator('[data-placement=A05]').count(),1);assert.equal(await page.locator('.v51-search-results > article').count(),4);assert.equal(await page.locator('[data-placement=A05]').evaluate(e=>Array.from(e.parentElement.children).slice(0,Array.from(e.parentElement.children).indexOf(e)).filter(n=>n.tagName==='ARTICLE').length),3);await shot('smart-direct-search');await page.getByRole('searchbox',{name:'ابحث عن نشاط أو منتج أو خدمة'}).fill('بيتزا');await page.locator('[data-placement=A04] .ad-caption').getByText('إعلان بيتزا معزول').waitFor();await page.getByRole('searchbox',{name:'ابحث عن نشاط أو منتج أو خدمة'}).fill('مجهول 123');await page.locator('[data-placement=A04]').waitFor({state:'detached'});await go('offers-ui','.resident-offers');await page.locator('[data-placement=A06] .ad-caption').getByText('إعلان عروض معزول').waitFor();await shot('smart-offers');await go('home','.resident-category-grid');await page.locator('.resident-category-grid button').filter({hasText:'مطاعم'}).click();await page.locator('[data-placement=A07] .ad-caption').getByText('إعلان مطاعم معزول').waitFor();await shot('smart-category');await go('store/'+bid,'.resident-store-hero');await page.locator('[data-placement=A08] .ad-caption').getByText('إعلان مكمل معزول').waitFor();assert.equal(await page.getByText('منافس مباشر ممنوع',{exact:true}).count(),0);await shot('smart-detail');await go('community/used','.community-results article');await page.locator('[data-placement=A09] .ad-caption').getByText('إعلان مجتمع معزول').waitFor();await shot('smart-community');await go('community/requests','.community-results article');await page.locator('[data-placement=A10] .ad-caption').getByText('إعلان طلب معزول').waitFor();await shot('smart-requests');await go('community/urgent','.community-results article');assert.equal(await page.locator('.smart-ad-placement').count(),0);console.log('PASS Smart Ads all ten browser placements, semantic search, competitor and emergency exclusions, impression and click');smartFixture=false;smartRows=[];await go('home','.resident-home');
  }
  if(role==='business'){
   await go('growth','.growth-page');await page.getByRole('button',{name:'+ اطلب إعلان',exact:true}).click();const form=page.locator('.growth-page form');await form.getByText('طلبات مرتبطة بمنتجاتك المنشورة: 1',{exact:true}).waitFor();await form.getByText('جلسات بحث مرتبطة بتخصصاتك: 8',{exact:true}).waitFor();await form.getByRole('button',{name:'اختيار الباقة المقترحة',exact:true}).waitFor();await form.getByRole('radio',{name:/^استهداف ·/}).check();await form.getByLabel('عنوان الإعلان',{exact:true}).fill('طلب إعلان معزول');await form.locator('input[type=checkbox]').check();await form.locator('.studio-placement-preview').waitFor();assert.equal(await form.locator('.studio-placement-preview a').count(),0);await shot('growth-merchant-preview');await form.getByRole('button',{name:'اطلب الإعلان',exact:true}).click();await page.getByRole('heading',{name:'طلب إعلان معزول',exact:true}).waitFor();assert.equal(growthWrites,1);await shot('growth-merchant-request');console.log('PASS merchant campaign request and preview');
  }
  if(role==='control'){
   growthRequests=[{id:smartId(204),business_id:bid,package_id:'target',goal:'contacts',title:'تكييف معزول',notes:'',preferred_days:7,needs_design:true,status:'accepted',quoted_price:100,created_at:business.created_at}];await go('growth-admin','.growth-page');await page.getByText('إدارة الباقات والأسعار',{exact:true}).waitFor();await page.getByRole('button',{name:'إنشاء وربط الحملة',exact:true}).waitFor();page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'إنشاء وربط الحملة',exact:true}).click();await page.getByText('تم ربط الحملة · استهداف · 7 يوم',{exact:true}).waitFor();assert.equal(growthConversions,1);await shot('growth-admin-packages');console.log('PASS atomic merchant campaign conversion fixture');
   await go('broadcast-admin','.growth-page');const form=page.locator('.growth-page form');await form.getByLabel('الجمهور',{exact:true}).selectOption('business');await form.getByLabel('المنطقة',{exact:true}).selectOption('n1');await form.getByRole('button',{name:'حساب الجمهور',exact:true}).click();await form.getByText('1 مستخدم · 1 صندوق إشعارات',{exact:true}).waitFor();assert.equal(broadcastPreview,1);assert.equal(broadcastWrites,0);await form.getByLabel('عنوان الإشعار',{exact:true}).fill('اختبار إرسال معزول');await form.getByLabel('محتوى الإشعار',{exact:true}).fill('رسالة معزولة فقط');await form.locator('input[type=file]').setInputFiles({name:'notice.png',mimeType:'image/png',buffer:Buffer.from(smartPng,'base64')});await form.getByAltText('صورة الإشعار',{exact:true}).waitFor();await shot('broadcast-target-preview');page.once('dialog',d=>d.accept());await form.getByRole('button',{name:'إرسال الإشعار',exact:true}).click();await form.getByText('تم تسجيل الإشعار لـ 1 صندوق إشعارات داخل التطبيق.',{exact:true}).waitFor();assert.equal(broadcastWrites,1);await page.getByText('قُبلت من خدمة Push: 1',{exact:true}).waitFor();assert.equal(noticeUploads,1);console.log('PASS targeted broadcast image preview, upload and reporting');
  }
  if(role==='resident'){noticeFixture=true;await page.evaluate(user=>localStorage.setItem('nargis-session-v2',JSON.stringify({access_token:'isolated-fixture-only',refresh_token:'isolated-fixture-only',expires_at:Math.floor(Date.now()/1000)+3600,user:{id:user}})),uid);await page.reload();await go('notices','.notice13');await page.getByRole('heading',{name:'إشعار معزول',exact:true}).waitFor();await page.locator('#notice-prefs-controls-v2').getByLabel('أوافق على تنبيهات العروض').check();await page.locator('#notice-prefs-controls-v2').getByLabel('محلات',{exact:true}).check();await page.getByRole('button',{name:'حفظ التفضيلات',exact:true}).click();await page.getByText('تم حفظ التفضيلات',{exact:true}).waitFor();assert.equal(noticePrefsWrites,1);await Promise.all([page.waitForResponse(r=>new URL(r.url()).pathname==='/rest/v1/rpc/open_smart_notice_v2'),page.locator('[data-smart-open]').click()]);assert.equal(noticeOpens,1);await shot('smart-notice-inbox');noticeFixture=false;await page.evaluate(()=>localStorage.removeItem('nargis-session-v2'));await page.reload();await go('home','.resident-home');}
  // Reject direct foreign-role navigation; hidden menu entries are not the only guard.
  const forbidden=role==='resident'?['admin-center','ads-admin','manage/'+bid]:role==='business'?['admin-center','ads-admin','directory-ui']:['business/new','manage/'+bid,'directory-ui'];
  for(const route of forbidden){await page.evaluate(h=>{location.hash='#'+h},route);await page.waitForFunction(expected=>location.hash==='#'+expected,initialRoute);await page.locator(role==='resident'?'.resident-home':'.role-home').waitFor({timeout:12000});}
  console.log('PASS V5.4 '+role+' direct foreign-role route rejection');
  // Header bell toggles notices from the previous screen, including a non-home page.
  await go('account','h1');const prior=await page.evaluate(()=>location.hash);
  const bell=page.locator('#ref-header .v51-bell');
  await bell.click();await page.waitForFunction(()=>location.hash==='#notices');
  await page.waitForFunction(()=>document.querySelector('.v51-bell')?.getAttribute('aria-expanded')==='true');
  await bell.click();await page.waitForFunction(hash=>location.hash===hash,prior);
  await page.waitForFunction(()=>document.querySelector('.v51-bell')?.getAttribute('aria-expanded')==='false');
  await go(initialRoute,role==='resident'?'.resident-home':'.role-home');
  if(role==='business')assert.equal(await page.locator('.role-home-shortcuts a[href="#notices"]').count(),0);
  const labels=await page.locator('button:visible,a.btn:visible,.owned-business-action:visible').evaluateAll(nodes=>nodes.filter(n=>n.textContent.trim()).map(n=>({text:n.textContent.trim(),align:getComputedStyle(n).textAlign})));
  assert.ok(labels.length>0,'action labels tested '+role);assert.ok(labels.every(x=>x.align==='center'),JSON.stringify(labels));
  console.log('PASS UI polish '+role+' bell toggle, centered action labels and no duplicate business shortcut');
  // Low-end device approximation: actual Chromium, constrained CPU/network and narrow screen.
  if(process.env.NARGIS_LOW_END==='1'){
   const cdp=await ctx.newCDPSession(page);
   try{
    await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:150,downloadThroughput:200000,uploadThroughput:93750,connectionType:'cellular3g'});
    await page.setViewportSize({width:320,height:640});await page.emulateMedia({reducedMotion:'reduce'});
    const target=role==='resident'?'.resident-home':'.role-home';
    await go(initialRoute,target);
    const start=Date.now();
    await page.reload({waitUntil:'domcontentloaded',timeout:30000});
    await page.locator('body:not([data-booting])').waitFor({timeout:30000});
    await page.locator(target).waitFor({timeout:30000});
    const elapsed=Date.now()-start;
    assert.ok(elapsed<30000,'constrained reload exceeds 30s');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'constrained screen overflow '+role);
    await shot(role+'-v53-constrained');
    console.log('PERF V5.3 constrained '+role+' reload-to-visible='+elapsed+'ms, CPU 4x, network 150ms/1.6Mbps, 320px (fixture API)');
   }finally{await cdp.send('Emulation.setCPUThrottlingRate',{rate:1});await cdp.detach();}
  }
  assert.deepEqual(errors,[],'page errors '+role);
  assert.deepEqual(unexpected,[],'unexpected API requests '+role);
  await ctx.close();
 }
 }finally{await browser.close();}
}
main().catch(e=>{console.error(e.stack);process.exitCode=1});
