'use strict';

const assert=require('node:assert/strict');
const {chromium}=require('playwright');

const preview=process.env.NARGIS_BUSINESS_PREVIEW_URL;
if(!preview)throw new Error('NARGIS_BUSINESS_PREVIEW_URL is required');
const supabaseHost='tvjghotcgsdzafnkeudn.supabase.co';
const userId='00000000-0000-4000-8000-000000000091';
const businessId='00000000-0000-4000-8000-000000000092';
const jpeg='/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD3+iiigD//2Q==';
const profile={display_name:'حساب اختبار معزول',contact_phone:'01000000000',area_id:'n1',building_number:'1'};
const business={id:businessId,name:'نشاط اختبار صور معزول',status:'approved',category_id:'shops',area_id:'n1',paused:false};

const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function assertSafe(state){assert.deepEqual(state.forbiddenHosts,[],'the test must not contact any other Supabase project');}
async function waitUntil(predicate,timeout=10000){const end=Date.now()+timeout;while(Date.now()<end){if(predicate())return;await sleep(50);}throw new Error('Timed out waiting for synthetic route condition');}
async function reply(route,status,data){
 await route.fulfill({status,contentType:'application/json',headers:{
  'access-control-allow-origin':'*',
  'access-control-allow-methods':'GET,POST,OPTIONS',
  'access-control-allow-headers':'*',
  'access-control-max-age':'86400'
 },body:data===null?'':JSON.stringify(data)});
}
async function makeScenario(name){
 const browser=await chromium.launch({headless:true});
 const context=await browser.newContext({serviceWorkers:'block',viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 await context.addInitScript(({userId,name})=>{
  localStorage.setItem('nargis-demo','false');
  window.__businessPhotoErrors=0;
  window.addEventListener('error',event=>{if(event.target instanceof HTMLImageElement&&event.target.classList.contains('owned-business-photo'))window.__businessPhotoErrors++;},true);
  localStorage.setItem('nargis-session-v2',JSON.stringify({
   access_token:'preview-route-test-access',
   refresh_token:'preview-route-test-refresh',
   expires_at:Math.floor(Date.now()/1000)+(name==='expired-session-slow-refresh'?-60:3600),
   user:{id:userId}
  }));
 },{userId,name});
 const page=await context.newPage();
 const state={photoRequests:0,businessRequests:0,refreshRequests:0,blockedWrites:[],forbiddenHosts:[],photoPending:false,failBusinessUntil:name==='feed-retry'?4:0};
 page.on('request',request=>{
  const url=new URL(request.url());
  if(url.hostname.endsWith('.supabase.co')&&!['GET','OPTIONS'].includes(request.method())&&!(name==='expired-session-slow-refresh'&&request.method()==='POST'&&url.pathname==='/auth/v1/token'&&url.searchParams.get('grant_type')==='refresh_token'))state.blockedWrites.push({method:request.method(),path:url.pathname});
 });
 await page.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url());
  if(!url.hostname.endsWith('.supabase.co'))return route.continue();
  if(url.hostname!==supabaseHost){state.forbiddenHosts.push(url.hostname);return route.abort();}
  if(request.method()==='OPTIONS')return reply(route,204,null);
  if(request.method()==='POST'&&url.pathname==='/auth/v1/token'&&url.searchParams.get('grant_type')==='refresh_token'&&name==='expired-session-slow-refresh'){
   state.refreshRequests++;await sleep(6500);
   return reply(route,200,{access_token:'synthetic-refreshed-access',refresh_token:'synthetic-refreshed-refresh',expires_in:3600,token_type:'bearer',user:{id:userId}});
  }
  if(request.method()!=='GET')return reply(route,405,{message:'Writes are disabled in this test'});
  if(url.pathname==='/rest/v1/profiles')return reply(route,200,[profile]);
  if(url.pathname==='/rest/v1/businesses'){
   state.businessRequests++;
   if(name==='slow-feed'||name==='expired-session-slow-refresh')await sleep(6500);
   if(state.businessRequests<=state.failBusinessUntil)return reply(route,503,{message:'synthetic read outage'});
   return reply(route,200,[business]);
  }
  if(url.pathname==='/rest/v1/entity_photos'){
   state.photoRequests++;state.photoPending=true;
   if(name==='slow-photo')await sleep(2500);
   if(name==='photo-500')return reply(route,500,{message:'synthetic image read failure'});
   if(name==='corrupt-photo')return reply(route,200,[{business_id:businessId,image_b64:'/9j/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'}]);
   state.photoPending=false;
   return reply(route,200,[{business_id:businessId,image_b64:jpeg}]);
  }
  if(url.pathname==='/auth/v1/user')return reply(route,200,{id:userId});
  return reply(route,200,[]);
 });
 state.startedAt=Date.now();
 await page.goto(preview.replace(/\/$/,'')+'/business.html#mine',{waitUntil:'domcontentloaded',timeout:180000});
 await page.waitForSelector('.business-home',{timeout:30000});
 return {browser,context,page,state};
}

(async()=>{
 const results=[];
 // Slow image: list must render while the intercepted image request is still pending.
 {
  const t=await makeScenario('slow-photo');
  try{
   await t.page.waitForSelector('.owned-business',{timeout:15000});
   await waitUntil(()=>t.state.photoRequests===1&&t.state.photoPending);
   assert.equal(t.state.photoPending,true,'slow image request should still be pending after list paint');
   assert.equal(await t.page.locator('.owned-business').count(),1,'activity card must render before photo response');
   await t.page.waitForFunction(()=>!!document.querySelector('img.owned-business-photo'),null,{timeout:10000});
   assertSafe(t.state);
   results.push({scenario:'slow-photo',listVisibleBeforeImageResponse:true,photoRequests:t.state.photoRequests,blockedSupabaseRequests:t.state.blockedWrites});
  }finally{await t.context.close();await t.browser.close();}
 }
 // A server response slower than the former 5s per-request deadline must still render the list.
 {
  const t=await makeScenario('slow-feed');
  try{
   await t.page.waitForSelector('.owned-business',{timeout:15000});
   assert.ok(t.state.businessRequests>=1,'the delayed businesses request must be exercised');
   assert.equal(await t.page.locator('.owned-business').count(),1,'list must render after a 6.5s metadata response');
   assertSafe(t.state);
   results.push({scenario:'slow-feed-metadata',businessRequests:t.state.businessRequests,listRendered:true,delayMs:6500});
  }finally{await t.context.close();await t.browser.close();}
 }
 // Expired session: token refresh and metadata fetch each take 6.5s. The overall
 // feed deadline must include both phases instead of expiring at the former 12s budget.
 {
  const t=await makeScenario('expired-session-slow-refresh');
  try{
   await t.page.waitForSelector('.owned-business',{timeout:20000});
   const elapsed=Date.now()-t.state.startedAt;
   assert.equal(t.state.refreshRequests,1,'expired session must trigger one synthetic refresh request');
   assert.ok(t.state.businessRequests>=1,'metadata request must follow successful token refresh');
   assert.ok(elapsed>=12000,'scenario must exercise sequential refresh and feed latency');
   assert.ok(elapsed<22000,'combined refresh and feed latency must fit the overall feed deadline');
   assert.equal(await t.page.locator('.owned-business').count(),1,'activity list must render after refresh and delayed metadata');
   assertSafe(t.state);
   results.push({scenario:'expired-session-slow-refresh',refreshRequests:t.state.refreshRequests,businessRequests:t.state.businessRequests,elapsedMs:elapsed,listRendered:true});
  }finally{await t.context.close();await t.browser.close();}
 }
 // Corrupt image: decode failure must restore the category placeholder.
 {
  const t=await makeScenario('corrupt-photo');
  try{
   await t.page.waitForSelector('.owned-business',{timeout:15000});
   await waitUntil(()=>t.state.photoRequests===1);
   await t.page.waitForFunction(()=>window.__businessPhotoErrors>0,null,{timeout:10000});
   await t.page.locator('img.owned-business-photo').waitFor({state:'detached',timeout:10000});
   await t.page.waitForSelector('.owned-business-photo.resident-business-photo-fallback',{timeout:10000});
   assert.equal(await t.page.locator('img.owned-business-photo').count(),0,'broken image element must be replaced by placeholder');
   assertSafe(t.state);
   results.push({scenario:'corrupt-photo',placeholderRestored:true,blockedSupabaseRequests:t.state.blockedWrites});
  }finally{await t.context.close();await t.browser.close();}
 }
 // HTTP 500 image: photo failure must not remove the activity.
 {
  const t=await makeScenario('photo-500');
  try{
   await t.page.waitForSelector('.owned-business',{timeout:15000});
   await waitUntil(()=>t.state.photoRequests>=2,15000);
   await t.page.waitForTimeout(100);
   assert.equal(await t.page.locator('.owned-business-photo.resident-business-photo-fallback').count(),1,'photo HTTP 500 must leave the placeholder visible');
   assert.equal(await t.page.locator('.owned-business').count(),1,'photo HTTP 500 must not hide activity');
   assertSafe(t.state);
   results.push({scenario:'photo-500',activityRetained:true,photoRequests:t.state.photoRequests});
  }finally{await t.context.close();await t.browser.close();}
 }
 // Feed outage: two failed GET attempts (the built-in single retry), then manual retry succeeds.
 {
  const t=await makeScenario('feed-retry');
  try{
   await waitUntil(()=>t.state.businessRequests>=4,15000);
   try{await t.page.waitForSelector('.role-home-message button',{timeout:10000});}
   catch(error){throw new Error('feed retry initial failure did not render; state='+JSON.stringify(t.state)+' pageText='+JSON.stringify((await t.page.locator('.business-home').innerText()).slice(0,500))+' cause='+error.message);}
   assert.match(await t.page.locator('.role-home-message').innerText(),/تعذر تحميل البيانات/);
   const before=t.state.businessRequests;
   t.state.failBusinessUntil=before;
   await t.page.locator('.role-home-message button').click();
   await t.page.waitForSelector('.owned-business',{timeout:15000});
   assert.ok(t.state.businessRequests>before,'manual retry must issue a new businesses GET');
   assertSafe(t.state);
   results.push({scenario:'feed-failure-then-retry',initialFailedRequests:before,requestsAfterRetry:t.state.businessRequests,recovered:true,blockedSupabaseRequests:t.state.blockedWrites});
  }finally{await t.context.close();await t.browser.close();}
 }
 for(const result of results)process.stdout.write('BUSINESS PHOTO PREVIEW '+JSON.stringify(result)+'\\n');
 const states=results.map(x=>x.scenario);
 assert.deepEqual(states,['slow-photo','slow-feed-metadata','expired-session-slow-refresh','corrupt-photo','photo-500','feed-failure-then-retry']);
 // Every Supabase request is intercepted. GET/OPTIONS receive synthetic fixtures;
 // the one synthetic auth refresh is fulfilled locally; every other non-read method is fulfilled with HTTP 405 before it can reach Supabase.
 // Any listed blockedSupabaseRequests are attempts that were stopped by page.route, not writes performed.
 assert.equal(results.length,6);
 // The route handler blocks every non-read request except the synthetic token refresh before network I/O.
 process.stdout.write('BUSINESS PHOTO PREVIEW SUMMARY '+JSON.stringify({scenarios:results.length,allSupabaseTrafficIntercepted:true,nonReadRequestsBlocked:true,results})+'\\n');
})().catch(error=>{process.stderr.write(String(error.stack||error)+'\\n');process.exitCode=1;});
