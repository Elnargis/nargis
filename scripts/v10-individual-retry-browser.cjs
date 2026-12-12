'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const origin='http://127.0.0.1:4173',uid='10000000-0000-4000-8000-000000000001',bid='20000000-0000-4000-8000-000000000001',pid='30000000-0000-4000-8000-000000000001',rid='40000000-0000-4000-8000-000000000001',tid='50000000-0000-4000-8000-000000000001',iid='60000000-0000-4000-8000-000000000001',iid2='60000000-0000-4000-8000-000000000002';
const business={id:bid,name:'متجر اختبار معزول',description:'بيانات الاختبار',status:'approved',paused:false,area_id:'n1',category_id:'shops',created_at:'2026-01-01T00:00:00Z'};
const mode=process.argv[2];if(!['search','posts','reports','admin'].includes(mode))throw Error('Unknown case');
(async()=>{const browser=await chromium.launch();try{
const ctx=await browser.newContext({viewport:{width:360,height:780},serviceWorkers:'block'}),errors=[],violations=[],calls=[];
let post=null,report=null,member=mode==='admin',bulkAvailable=true,bulkRevision=2,taxName='تخصص اختبار',taxEnabled=true;
const signed=mode!=='search';
if(signed)await ctx.addInitScript(user=>localStorage.setItem('nargis-session-v2',JSON.stringify({access_token:'fixture',refresh_token:'fixture',expires_at:Math.floor(Date.now()/1000)+3600,user:{id:user}})),uid);
const check=(ok,label)=>{if(!ok)violations.push(label)};
await ctx.route('**/*',async r=>{const req=r.request(),u=new URL(req.url()),method=req.method();if(u.origin===origin)return r.continue();if(u.origin!=='https://aaaaaaaaaaaaaaaaaaaa.supabase.co')return r.abort();
const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'};const json=(data,status=200)=>r.fulfill({status,headers,contentType:'application/json',body:JSON.stringify(data)});
if(method==='OPTIONS')return r.fulfill({status:204,headers});
const q=u.searchParams,table=u.pathname.split('/').pop(),body=method==='POST'||method==='PATCH'?req.postDataJSON():null;
if(u.pathname==='/auth/v1/user')return json({id:uid,email:'fixture@example.test'});
if(table==='admin_members')return json(member?[{user_id:uid}]:[]);
if(table==='businesses'){
 if(mode==='business'&&q.get('id')==='eq.'+bid){check(q.get('owner_id')==='eq.'+uid,'catalog ownership query');return json([business]);}
 if(mode==='search'&&q.get('limit')==='24'&&q.get('offset')!==null){calls.push('search:'+q.get('offset'));check(q.get('status')==='eq.approved'&&q.get('paused')==='eq.false','public business filters');if(q.get('or')||q.get('and'))check((q.get('or')||q.get('and')).includes('اختبار'),'search literal');return json(q.get('offset')==='0'?Array.from({length:24},(_,i)=>({...business,id:'20000000-0000-4000-8000-'+String(i+1).padStart(12,'0'),name:'متجر اختبار '+(i+1)})):[{...business,name:'نتيجة الصفحة الثانية'}]);}
 return json([]);
}
if(table==='catalog_items'&&mode==='business'&&q.get('business_id')==='eq.'+bid)return json([{id:iid,business_id:bid,name:'منتج اختبار متاح',status:'approved',available:bulkAvailable,price:50,review_revision:bulkRevision},{id:iid2,business_id:bid,name:'منتج اختبار موقوف',status:'suspended',available:false,price:60,review_revision:4}]);
if(table==='catalog_bulk_availability'&&mode==='business'){calls.push('bulk');check(JSON.stringify(body)===JSON.stringify({p_business:bid,p_items:[{id:iid,revision:2}],p_available:false}),'bulk exact item/revision scope');bulkAvailable=false;bulkRevision++;return json(1);}
if(table==='community_posts'&&mode==='posts'){
 if(method==='POST'){calls.push('create');check(body.kind==='request'&&body.title==='طلب اختبار معزول'&&body.contact_consent===false&&!('author_id'in body),'create body');post={...body,id:pid,author_id:uid,status:'approved',closed:false,created_at:'2026-01-01T00:00:00Z',expires_at:'2099-01-01T00:00:00Z',review_revision:1};return json([post]);}
 if(method==='PATCH'){calls.push('edit');check(q.get('author_id')==='eq.'+uid&&q.get('id')==='eq.'+pid&&q.get('review_revision')==='eq.1'&&body.status==='pending'&&!('kind'in body),'edit owner/revision scope');post={...post,...body,review_revision:2};return json([post]);}
 if(q.get('author_id')==='eq.'+uid){if(q.get('id'))check(q.get('id')==='eq.'+pid,'edit identity');return json(post?[post]:[]);}
}
if(table==='change_post_lifecycle'&&mode==='posts'){calls.push('close');check(body.p_post===pid&&body.p_action==='close'&&body.p_revision===2,'lifecycle revision');post={...post,closed:true,review_revision:3};return json(true);}
if(table==='reports'&&mode==='reports'){
 if(method==='POST'){calls.push('report');check(body.business_id===bid&&body.reason==='سبب بلاغ اختباري'&&!('reporter_id'in body),'report target and data');if(calls.filter(x=>x==='report').length===1)return json({message:'fixture rejection'},403);report={id:rid,reason:body.reason,status:'pending',created_at:'2026-01-01T00:00:00Z'};return json([report]);}
 check(q.get('reporter_id')==='eq.'+uid,'reporter owner scope');return json(report?[report]:[]);
}
if(table==='account_control_history'&&mode==='admin'){calls.push('history');check(member&&body.p_user===tid&&body.p_offset===0,'history member and account scope');return json([{suspended:true,reason:'قرار اختبار معزول',created_at:'2026-01-01T00:00:00Z'}]);}
if(table==='business_subcategories'&&mode==='admin'){
 if(method==='PATCH'){calls.push('taxonomy');check(member&&q.get('id')==='eq.'+tid&&body.name==='تخصص اختبار محدث'&&body.enabled===false,'taxonomy patch scope');taxName=body.name;taxEnabled=body.enabled;return json([{id:tid,name:taxName,enabled:taxEnabled,category_id:'services'}]);}
 if(method==='GET'){check(member,'taxonomy read before admin membership');return json([{id:tid,name:taxName,enabled:taxEnabled,category_id:'services'}]);}
}
if(method!=='GET'&&!['record_smart_ad_v1','record_search_interest_v2'].includes(table)&&!u.pathname.includes('/rpc/'))violations.push('unexpected write '+table);
return json([]);});
const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
const goto=async h=>{await page.evaluate(h=>location.hash=h,h)};
const click=async target=>{await target.waitFor();await target.evaluate(el=>el.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'}));await target.click();};
if(mode==='search'){
 await page.goto(origin+'/#discover');const form=page.locator('#advanced');await form.locator('input[name=q]').fill('اختبار');await click(form.getByRole('button',{name:'بحث'}));await page.getByRole('heading',{name:'متجر اختبار 24',exact:true}).waitFor();
 await click(page.locator('#next'));await page.getByRole('heading',{name:'نتيجة الصفحة الثانية'}).waitFor();await click(page.locator('#prev'));await page.getByRole('heading',{name:'متجر اختبار 24',exact:true}).waitFor();
 await goto('#search/'+encodeURIComponent('اختبار'));await form.locator('input[name=q]').waitFor();assert.equal(await form.locator('input[name=q]').inputValue(),'اختبار');await page.getByRole('heading',{name:'متجر اختبار 24',exact:true}).waitFor();assert.ok(calls.includes('search:24'));
}
if(mode==='posts'){
 await page.goto(origin+'/#publish');await click(page.locator('a[href="#new-post/request"]'));const form=page.locator('#post-form');await form.locator('[name=title]').fill('طلب اختبار معزول');await form.locator('[name=description]').fill('وصف طلب اختباري واضح');await click(form.locator('button'));await page.getByRole('heading',{name:'طلباتي ومنشوراتي',exact:true}).waitFor();await click(page.locator('a[href="#edit-post/'+pid+'"]'));await form.locator('[name=title]').fill('طلب اختبار محدث');await click(form.locator('button'));await page.getByRole('heading',{name:'طلب اختبار محدث',exact:true}).waitFor();await click(page.locator('[data-post-life16=close]'));await page.locator('[data-post-life16=renew]').waitFor();assert.deepEqual(calls,['create','edit','close']);
}
if(mode==='reports'){
 await page.goto(origin+'/#report/business_id/'+bid);const f=page.locator('#report-form');await f.locator('textarea').fill('سبب بلاغ اختباري');await click(f.locator('button'));await page.getByText('تعذر الحفظ. راجع البيانات وحاول مرة أخرى.',{exact:true}).waitFor();await click(f.locator('button'));await page.getByRole('heading',{name:'بلاغاتي',exact:true}).waitFor();await page.getByText('سبب بلاغ اختباري',{exact:true}).waitFor();assert.deepEqual(calls,['report','report']);
}
if(mode==='business'){
 await page.goto(origin+'/business.html#catalog-tools/'+bid);await page.locator('#cat-all13').click();assert.equal(await page.locator('input[value="'+iid+'"]').isChecked(),true);assert.equal(await page.locator('input[value="'+iid2+'"]').isDisabled(),true);assert.equal(await page.locator('input[value="'+iid2+'"]').isChecked(),false);await page.locator('[data-bulk13=false]').click();await page.locator('.catalog-row13').filter({hasText:'منتج اختبار متاح'}).getByText(/غير متاح/).waitFor();assert.deepEqual(calls,['bulk']);
}
if(mode==='admin'){
 await page.goto(origin+'/control.html#account-history/'+tid+'/0');await page.getByText('قرار اختبار معزول',{exact:true}).waitFor();await goto('#taxonomy/services');const row=page.locator('[data-tax13="'+tid+'"]');await row.locator('[name=name]').fill('تخصص اختبار محدث');await row.locator('[name=enabled]').uncheck();await click(row.locator('button'));await page.waitForFunction(()=>document.querySelector('[data-tax13] [name=enabled]')?.checked===false);await page.waitForFunction(()=>document.querySelector('[data-tax13] [name=name]')?.value==='تخصص اختبار محدث');assert.deepEqual(calls,['history','taxonomy']);member=false;await goto('#account-history/'+tid+'/0');await page.locator('#main .empty strong').filter({hasText:'غير مصرح'}).waitFor();assert.equal(calls.filter(x=>x==='history').length,1);
}
assert.equal(await page.locator('dialog.install-offer[open]').count(),0,'deep-link task must not be interrupted by automatic install offer');await ctx.unrouteAll({behavior:'wait'});assert.deepEqual(violations,[]);assert.deepEqual(errors,[]);console.log('PASS V10 '+mode.toUpperCase()+' isolated browser: '+calls.join(', '));await ctx.close();
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
