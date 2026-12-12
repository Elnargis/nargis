'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const origin='http://127.0.0.1:4173',uid='10000000-0000-4000-8000-000000000001',bid='20000000-0000-4000-8000-000000000001';
const business={id:bid,name:'نشاط اختبار المفضلة',description:'بيانات معزولة',category_id:'shops',area_id:'n1',status:'approved',paused:false,created_at:'2026-01-01T00:00:00Z',public_phone:null};
(async()=>{const browser=await chromium.launch();try{
for(const signed of (process.env.NARGIS_FAVORITES_GUEST==='1'?[false,true]:[true])){
 const ctx=await browser.newContext({viewport:{width:360,height:780},serviceWorkers:'block'});let saved=false,adds=0,deletes=0,reads=0,feedReads=0;const violations=[];
 if(signed)await ctx.addInitScript(user=>localStorage.setItem('nargis-session-v2',JSON.stringify({access_token:'fixture',refresh_token:'fixture',expires_at:Math.floor(Date.now()/1000)+3600,user:{id:user}})),uid);
 await ctx.route('**/*',async r=>{const req=r.request(),u=new URL(req.url()),method=req.method();if(u.origin===origin)return r.continue();if(u.origin!=='https://aaaaaaaaaaaaaaaaaaaa.supabase.co')return r.abort();
 const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'};const json=(data,status=200)=>r.fulfill({status,headers,contentType:'application/json',body:JSON.stringify(data)});
 if(method==='OPTIONS')return r.fulfill({status:204,headers});
 if(u.pathname==='/auth/v1/user')return json({id:uid,email:'fixture@example.test'});
 if(u.pathname==='/rest/v1/businesses')return json([business]);
 if(u.pathname==='/rest/v1/offers'&&u.searchParams.has('business_id')){if(u.searchParams.get('businesses.status')!=='eq.approved'||u.searchParams.get('businesses.paused')!=='eq.false'||u.searchParams.get('status')!=='eq.approved')violations.push('unsafe notification offer query: '+u.search);return json([]);}
 if(u.pathname==='/rest/v1/favorites'){
  if(!signed){violations.push('anonymous favorite request');return json({},403)}
  if(method==='POST'){adds++;if(JSON.stringify(req.postDataJSON())!==JSON.stringify({business_id:bid}))violations.push('unexpected save body');saved=true;return r.fulfill({status:204,headers});}
  if(u.searchParams.get('user_id')!=='eq.'+uid)violations.push('missing owner filter');
  if(method==='DELETE'){deletes++;if(u.searchParams.get('business_id')!=='eq.'+bid)violations.push('missing business filter');if(deletes===1)return json({message:'fixture rejection'},403);saved=false;return json([{business_id:bid,user_id:uid}]);}
  const selection=u.searchParams.get('select')||'';
  if(selection==='business_id,created_at'){
   feedReads++;if(u.searchParams.get('limit')!=='30')violations.push('unbounded notification favorites read');
   return json(saved?[{business_id:bid,created_at:'2026-01-01T00:00:00Z'}]:[]);
  }
  reads++;if(!selection.includes('businesses!inner(')||u.searchParams.get('businesses.status')!=='eq.approved'||u.searchParams.get('businesses.paused')!=='eq.false')violations.push('missing visibility filter: '+u.search);
  return json(saved?[{business_id:bid,businesses:business}]:[]);
 }
 return json([]);});
 const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 if(!signed){await page.goto(origin+'/#favorites/0');await page.waitForFunction(()=>location.hash==='#account');assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('nargis-auth-intent13'))),'#favorites/0');assert.equal(adds+deletes+reads,0);}
 else {
  await page.goto(origin+'/#directory/shops/0');
  const save=page.locator('[data-fav="'+bid+'"]').first();await save.waitFor();await save.click();await page.getByText('تم الحفظ',{exact:true}).waitFor();assert.equal(adds,1);
  await page.evaluate(()=>location.hash='#favorites/0');await page.getByRole('heading',{name:'المفضلة',exact:true}).waitFor();await page.getByRole('heading',{name:business.name}).waitFor();
  await page.getByRole('button',{name:'إزالة',exact:true}).click();await page.getByRole('button',{name:'تعذر الإزالة',exact:true}).waitFor();assert.equal(saved,true);
  await page.getByRole('button',{name:'تعذر الإزالة',exact:true}).click();await page.getByText('مفيش أنشطة هنا لسه',{exact:true}).waitFor();assert.equal(deletes,2);assert.equal(saved,false);assert.ok(reads>=2);console.log('Scoped favorites list reads='+reads+'; notification metadata reads='+feedReads);
 }
 assert.deepEqual(violations,[]);assert.deepEqual(errors,[]);console.log('PASS V10 FAVORITES '+(signed?'save, owner-scoped read, rejected removal and successful retry':'guest login intent and zero favorite requests'));await ctx.close();
}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
