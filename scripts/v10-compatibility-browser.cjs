'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const local='http://127.0.0.1:4173';
const roles={resident:{origin:'https://elnargis.pages.dev',entry:'/index.html',home:'#home'},business:{origin:'https://nargis-business.pages.dev',entry:'/business.html',home:'#mine'},control:{origin:'https://nargis-admin.pages.dev',entry:'/control.html',home:'#admin-center'}};
(async()=>{const browser=await chromium.launch();try{
 for(const [role,config] of Object.entries(roles)){
  if(role==='resident'&&process.env.NARGIS_COMPAT_ALL!=='1')continue;
  const context=await browser.newContext({viewport:{width:360,height:780},serviceWorkers:'block'}),errors=[],writes=[];
  // Named-host behavior is emulated; all static bytes come exclusively from the local build.
  await context.route('**/*',async route=>{const req=route.request(),u=new URL(req.url());
   if(u.origin===config.origin){if(req.method()!=='GET'){writes.push(u.pathname);return route.abort();}
    const p=u.pathname==='/'?config.entry:u.pathname;
    const response=await route.fetch({url:local+p+u.search,maxRedirects:0});
    return route.fulfill({response});}
   if(u.origin==='https://aaaaaaaaaaaaaaaaaaaa.supabase.co'){
    const h={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'};
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:h});
    if(req.method()!=='GET'){writes.push(u.pathname);return route.fulfill({status:403,headers:h,contentType:'application/json',body:'{}'});}
    return route.fulfill({status:200,headers:h,contentType:'application/json',body:'[]'});}
   return route.abort();
  });
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
  for(const hash of ['#recover','#reset-password','#auth-return']){
   await page.goto(config.origin+'/'+hash);await page.waitForFunction(()=>location.hash==='#account'&&document.getElementById('main')?.getAttribute('aria-busy')==='false');
   assert.equal(await page.locator('body').getAttribute('data-app-role'),role);
  }
  if(role==='resident'){
   for(const hash of ['#admin','#review-items','#review-community','#review05/reports','#more']){
    await page.goto(config.origin+'/'+hash);await page.waitForFunction(()=>location.hash==='#home'&&document.getElementById('main')?.getAttribute('aria-busy')==='false');
   }
  }
  assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
  console.log('PASS V10 COMPAT '+role+': retired auth redirect'+(role==='resident'?'; legacy admin aliases denied and more redirected':'')+'; no writes or live requests');
  await context.unrouteAll({behavior:'wait'});
  await context.close();
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
