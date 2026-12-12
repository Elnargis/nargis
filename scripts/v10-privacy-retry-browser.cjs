'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs/promises');
const origin='http://127.0.0.1:4173',uid='10000000-0000-4000-8000-000000000001',bid='20000000-0000-4000-8000-000000000001',sid='30000000-0000-4000-8000-000000000001',rid='40000000-0000-4000-8000-000000000001';
const mode=process.argv[2];if(!['privacy'].includes(mode))throw Error('Unknown case');
const business={id:bid,name:'نشاط دليل اختباري',description:'بيانات اختبار',category_id:'services',area_id:'n1',status:'approved',paused:false,created_at:'2026-01-01T00:00:00Z'};
(async()=>{const b=await chromium.launch();try{
 const ctx=await b.newContext({viewport:{width:360,height:780},serviceWorkers:'block',acceptDownloads:true});const violations=[],errors=[],calls=[],exported=new Set();let request=null,enabled=true;
 if(mode==='privacy')await ctx.addInitScript(user=>localStorage.setItem('nargis-session-v2',JSON.stringify({access_token:'fixture',refresh_token:'fixture',expires_at:Math.floor(Date.now()/1000)+3600,user:{id:user}})),uid);
 const ownership={profiles:'id',businesses:'owner_id',community_posts:'author_id',favorites:'user_id',reports:'reporter_id',loyalty_members:'resident_id',group_members:'resident_id',moderation_appeals:'requester_id',account_requests:'requester_id',account_notices:'recipient_id'};
 const check=(ok,label)=>{if(!ok)violations.push(label)};
 await ctx.route('**/*',async r=>{const req=r.request(),u=new URL(req.url()),method=req.method();if(u.origin===origin)return r.continue();if(u.origin!=='https://aaaaaaaaaaaaaaaaaaaa.supabase.co')return r.abort();
 const h={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'};const json=(data,status=200)=>r.fulfill({status,headers:h,contentType:'application/json',body:JSON.stringify(data)});
 if(method==='OPTIONS')return r.fulfill({status:204,headers:h});const q=u.searchParams,table=u.pathname.split('/').pop();
 if(u.pathname==='/auth/v1/user')return json({id:uid,email:'fixture@example.test'});
 if(mode==='directory'){
  if(table==='business_subcategories'){check(q.get('category_id')==='eq.services'&&q.get('enabled')==='eq.true','enabled/category scope');if(q.get('id')){calls.push('specialty');check(q.get('id')==='eq.'+sid,'specialty identity');return json(enabled?[{id:sid,name:'تخصص اختبار'}]:[]);}calls.push('category');return json([{id:sid,name:'تخصص اختبار'}]);}
  if(table==='businesses'&&q.get('category_id')==='eq.services'){check(q.get('status')==='eq.approved'&&q.get('paused')==='eq.false','public visibility');if(q.get('subcategory_id')){check(q.get('subcategory_id')==='eq.'+sid,'specialty filter');calls.push('filtered');}return json([business]);}
 }else{
  if(method==='GET'&&q.get('limit')==='100'&&Object.hasOwn(ownership,table)){exported.add(table);check(q.get(ownership[table])==='eq.'+uid,'export ownership '+table);check(!/token|image_b64|password/.test(q.get('select')||''),'private fields in export '+table);return json(table==='profiles'?[{id:uid,display_name:'حساب اختباري'}]:[]);}
  if(table==='account_requests'){
   if(method==='POST'){const d=req.postDataJSON();calls.push('create');check(d.kind==='closure'&&d.message==='طلب اختباري'&&!('requester_id'in d),'request body');request={id:rid,kind:d.kind,message:d.message,status:'pending',requester_id:uid,created_at:'2026-01-01T00:00:00Z'};return json([request]);}
   if(method==='PATCH'){calls.push('cancel');check(q.get('requester_id')==='eq.'+uid&&q.get('id')==='eq.'+rid&&q.get('status')==='eq.pending'&&req.postDataJSON().status==='cancelled','cancel scope');request={...request,status:'cancelled'};return json([request]);}
   check(q.get('requester_id')==='eq.'+uid,'request list ownership');return json(request?[request]:[]);
  }
 }
 if(method!=='GET'&&!u.pathname.includes('/rpc/'))violations.push('unexpected write '+table);return json([]);});
 const page=await ctx.newPage();
 const click=async target=>{await target.waitFor();await target.evaluate(el=>el.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'}));await target.click();};page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 if(mode==='directory'){
  await page.goto(origin+'/#category/services');await page.getByRole('link',{name:'تخصص اختبار',exact:true}).waitFor();await page.getByRole('heading',{name:business.name}).waitFor();await page.getByRole('link',{name:'تخصص اختبار',exact:true}).click();await page.getByRole('heading',{name:'تخصص اختبار',exact:true}).waitFor();await page.getByRole('heading',{name:business.name}).waitFor();assert.ok(calls.includes('filtered'));enabled=false;await page.reload();await page.getByText('التخصص غير متاح',{exact:true}).waitFor();
  await page.evaluate(()=>location.hash='#directory/services/0');await page.getByRole('heading',{name:business.name}).waitFor();
 }else{
  await page.goto(origin+'/#account-requests/0');const form=page.locator('#account-request14');await form.locator('[name=kind]').selectOption('closure');await form.locator('textarea').fill('طلب اختباري');await click(form.locator('button'));await page.locator('[data-cancel14="'+rid+'"]').waitFor();await click(page.locator('[data-cancel14="'+rid+'"]'));await page.locator('[data-cancel14="'+rid+'"]').waitFor({state:'detached'});assert.deepEqual(calls,['create','cancel']);
  await page.evaluate(()=>location.hash='#account-export');const download=page.waitForEvent('download');await click(page.locator('#export14'));const file=await download;assert.equal(file.suggestedFilename(),'nargis-my-data.json');const data=JSON.parse(await fs.readFile(await file.path(),'utf8'));assert.equal(data.account.id,uid);assert.equal(data.profiles[0].display_name,'حساب اختباري');assert.deepEqual([...exported].sort(),Object.keys(ownership).sort());assert.ok(!JSON.stringify(data).includes('access_token'));
 }
 assert.equal(await page.locator('dialog.install-offer[open]').count(),0,'privacy task must not be interrupted');await ctx.unrouteAll({behavior:'wait'});assert.deepEqual(violations,[]);assert.deepEqual(errors,[]);console.log('PASS V10 '+mode.toUpperCase()+' isolated browser: '+calls.join(', '));await ctx.close();
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
