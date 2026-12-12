'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const origin='http://127.0.0.1:4173',uid='10000000-0000-4000-8000-000000000001',bid='20000000-0000-4000-8000-000000000001',gid='30000000-0000-4000-8000-000000000001';
(async()=>{const b=await chromium.launch();try{for(const signed of [false,true]){
 const ctx=await b.newContext({viewport:{width:360,height:780},serviceWorkers:'block'});let joined=false,joins=0,leaves=0;
 if(signed)await ctx.addInitScript(user=>localStorage.setItem('nargis-session-v2',JSON.stringify({access_token:'fixture',refresh_token:'fixture',expires_at:Math.floor(Date.now()/1000)+3600,user:{id:user}})),uid);
 await ctx.route('**/*',async r=>{const u=new URL(r.request().url()),method=r.request().method();if(u.origin===origin)return r.continue();if(u.origin!=='https://aaaaaaaaaaaaaaaaaaaa.supabase.co')return r.abort();
 const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'};const json=(data,status=200)=>r.fulfill({status,headers,contentType:'application/json',body:JSON.stringify(data)});
 if(method==='OPTIONS')return r.fulfill({status:204,headers});
 const campaign={id:gid,business_id:bid,title:'حملة اختبارية',description:'اهتمام فقط',price:50,target:5,joined_count:joined?1:0,ends_at:'2030-01-01T00:00:00Z',status:'approved',businesses:{name:'نشاط اختباري',id:bid,status:'approved',area_id:'n1'}};
 if(u.pathname==='/auth/v1/user')return json({id:uid,email:'fixture@example.test'});
 if(u.pathname==='/rest/v1/group_campaigns'){assert.equal(u.searchParams.get('status'),'eq.approved');assert.equal(u.searchParams.get('businesses.paused'),'eq.false');return json([campaign]);}
 if(u.pathname==='/rest/v1/group_members'){
  if(method==='POST'){assert.equal(signed,true);assert.deepEqual(r.request().postDataJSON(),{campaign_id:gid});joins++;joined=true;return json([{campaign_id:gid,resident_id:uid}]);}
  assert.equal(u.searchParams.get('resident_id'),'eq.'+uid);
  if(method==='DELETE'){assert.equal(u.searchParams.get('campaign_id'),'eq.'+gid);leaves++;joined=false;return json([{campaign_id:gid,resident_id:uid}]);}
  return json(joined?[{campaign_id:gid,group_campaigns:campaign}]:[]);
 }
 return json([]);});
 const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto(origin+'/#groups/0');await p.getByRole('heading',{name:'حملة اختبارية'}).waitFor();
 if(!signed){await p.getByRole('link',{name:'سجل دخولك',exact:true}).click();await p.waitForFunction(()=>location.hash==='#account');assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('nargis-auth-intent13'))),'#groups/0');assert.equal(joins,0);}
 else{await p.getByRole('button',{name:'مهتم بالعرض'}).click();await p.getByRole('button',{name:'إلغاء الاهتمام'}).waitFor();assert.equal(joins,1);await p.evaluate(()=>location.hash='#my-groups');await p.getByRole('heading',{name:'مشاركاتي في الشراء الجماعي'}).waitFor();await p.getByRole('button',{name:'إلغاء الاهتمام'}).click();await p.getByText('لا توجد مشاركات',{exact:true}).waitFor();assert.equal(leaves,1);await p.getByRole('link',{name:'العروض الجماعية'}).click();await p.getByRole('button',{name:'مهتم بالعرض'}).waitFor();}
 assert.deepEqual(errors,[]);console.log('PASS V10 GROUPS '+(signed?'join, personal participation, leave and browse again':'public browse, preserved login intent, zero writes'));await ctx.close();
 }}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
