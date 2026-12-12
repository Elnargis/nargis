'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const origin='http://127.0.0.1:4173',uid='10000000-0000-4000-8000-000000000001',member='20000000-0000-4000-8000-000000000001';
(async()=>{const b=await chromium.launch();try{for(const [role,entry,home] of [['resident','index.html','home'],['business','business.html','mine'],['control','control.html','admin-center']]){
 const ctx=await b.newContext({viewport:{width:360,height:780},serviceWorkers:'block'});
 await ctx.addInitScript(user=>localStorage.setItem('nargis-session-v2',JSON.stringify({access_token:'fixture',refresh_token:'fixture',expires_at:Math.floor(Date.now()/1000)+3600,user:{id:user}})),uid);
 let historyQueries=0;
 await ctx.route('**/*',async r=>{const u=new URL(r.request().url());if(u.origin===origin)return r.continue();if(u.origin!=='https://aaaaaaaaaaaaaaaaaaaa.supabase.co')return r.abort();
 let data=[];if(u.pathname==='/auth/v1/user')data={id:uid,email:'fixture@example.test'};else if(u.pathname==='/rest/v1/loyalty_members'){if(u.searchParams.has('id')){assert.equal(u.searchParams.get('resident_id'),'eq.'+uid);historyQueries++;}data=[{id:member,balance:2,loyalty_programs:{reward:'مكافأة',target:5,businesses:{name:'نشاط اختباري'}}}];}else if(u.pathname==='/rest/v1/loyalty_events')data=[{id:member,action:'stamp',delta:1,created_at:'2026-12-01T00:00:00Z'}];
 return r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'},body:JSON.stringify(data)});});
 const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin+'/'+entry+'#'+(role==='resident'?'loyalty':'loyalty-history/'+member+'/0'));
 await page.waitForFunction(()=>!!window.nargisHomeFeed);
 if(role==='resident'){
  await page.getByRole('link',{name:'سجل الأختام والمكافآت'}).click();
  await page.getByRole('heading',{name:'سجل كارت الولاء'}).waitFor();
  assert.equal(historyQueries,1);await page.getByRole('link',{name:'‹ كروتي'}).click();await page.getByRole('heading',{name:'كروت الولاء'}).waitFor();
 }else{await page.waitForFunction(h=>location.hash==='#'+h,home);assert.equal(historyQueries,0);}
 // Use forced GC via CDP for a reproducible same-document retained-heap sample.
 const cdp=await ctx.newCDPSession(page);await cdp.send('HeapProfiler.enable');
 const sample=async()=>{await cdp.send('HeapProfiler.collectGarbage');const heap=await cdp.send('Runtime.getHeapUsage'),dom=await cdp.send('Memory.getDOMCounters');return {heap:heap.usedSize,nodes:dom.nodes,listeners:dom.jsEventListeners};};
 const cycle=async()=>{await page.evaluate(()=>location.hash='#account');await page.waitForFunction(()=>location.hash==='#account'&&!document.getElementById('main').hidden);await page.evaluate(h=>location.hash='#'+h,home);await page.waitForFunction(h=>location.hash==='#'+h&&document.getElementById('main').hidden,home);};
 for(let i=0;i<5;i++)await cycle();const before=await sample();
 for(let i=0;i<20;i++)await cycle();const after=await sample();
 assert.ok(after.heap-before.heap<8*1024*1024,role+' excessive retained JS heap');
 assert.ok(after.nodes-before.nodes<500,role+' excessive retained nodes');
 assert.deepEqual(errors,[]);console.log('PASS V9 '+role+' loyalty route and 20 navigation cycles; memory '+JSON.stringify({before,after,deltaHeap:after.heap-before.heap,deltaNodes:after.nodes-before.nodes}));await ctx.close();
 }}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1});
