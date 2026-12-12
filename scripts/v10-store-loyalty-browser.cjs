'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const origin='http://127.0.0.1:4173',uid='10000000-0000-4000-8000-000000000001',bid='20000000-0000-4000-8000-000000000001',pid='30000000-0000-4000-8000-000000000001',mid='40000000-0000-4000-8000-000000000001';
(async()=>{const b=await chromium.launch();try{for(const signed of [false,true]){
 const ctx=await b.newContext({viewport:{width:360,height:780},serviceWorkers:'block'});let member=false,writes=0,failJoin=true;
 if(signed)await ctx.addInitScript(user=>localStorage.setItem('nargis-session-v2',JSON.stringify({access_token:'fixture',refresh_token:'fixture',expires_at:Math.floor(Date.now()/1000)+3600,user:{id:user}})),uid);
 await ctx.route('**/*',async r=>{const u=new URL(r.request().url()),method=r.request().method();if(u.origin===origin)return r.continue();if(u.origin!=='https://aaaaaaaaaaaaaaaaaaaa.supabase.co')return r.abort();
 const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'};let data=[];
 const json=(value,status=200)=>r.fulfill({status,headers,contentType:'application/json',body:JSON.stringify(value)});
 if(method==='OPTIONS')return r.fulfill({status:204,headers});
 if(u.pathname==='/auth/v1/user')data={id:uid,email:'fixture@example.test'};
 else if(u.pathname==='/rest/v1/businesses')data=[{id:bid,name:'نشاط اختباري',description:'نشاط معزول',category_id:'shops',area_id:'n1',status:'approved',paused:false}];
 else if(u.pathname==='/rest/v1/loyalty_programs'){assert.equal(u.searchParams.get('business_id'),'eq.'+bid);assert.equal(u.searchParams.get('status'),'eq.approved');data=[{id:pid,reward:'مكافأة اختبارية',target:5}];}
 else if(u.pathname==='/rest/v1/loyalty_members'){
  if(method==='POST'){assert.equal(signed,true);assert.deepEqual(r.request().postDataJSON(),{program_id:pid});writes++;if(failJoin){failJoin=false;return json({code:'42501'},403)}member=true;data=[{id:mid,balance:0}];}
  else{assert.equal(u.searchParams.get('resident_id'),'eq.'+uid);data=member?[{id:mid,balance:0,loyalty_programs:{reward:'مكافأة اختبارية',target:5,businesses:{name:'نشاط اختباري'}}}]:[];}
 }
 return json(data);});
 const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(origin+'/#store/'+bid);const panel=page.locator('[data-store-loyalty]');await panel.getByText('مكافأة اختبارية بعد 5 أختام').waitFor();
 if(!signed){await panel.getByRole('button',{name:'سجل دخولك للانضمام'}).click();await page.waitForFunction(()=>location.hash==='#account');assert.equal(writes,0);}
 else{await panel.getByRole('button',{name:'انضم للولاء'}).click();await panel.getByRole('status').waitFor();assert.equal(writes,1);await panel.getByRole('button',{name:'انضم للولاء'}).click();await panel.getByRole('link',{name:'كارتك'}).waitFor();assert.equal(writes,2);await page.reload();await panel.getByRole('link',{name:'كارتك'}).click();await page.getByRole('heading',{name:'كروت الولاء'}).waitFor();assert.equal(writes,2);}
 assert.deepEqual(errors,[]);console.log('PASS V10 store loyalty '+(signed?'rejected write, retry, persisted membership and card link':'signed-out login redirect; zero writes'));await ctx.close();
 }}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
