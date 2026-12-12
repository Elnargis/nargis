'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const origin='http://127.0.0.1:4173',uid='10000000-0000-4000-8000-000000000001',mode=process.argv[2],role=mode.startsWith('business')?'business':'resident',entry=role==='business'?'/business.html':'/',home=role==='business'?'#mine':'#home';
(async()=>{const b=await chromium.launch();try{const ctx=await b.newContext({viewport:{width:360,height:780},serviceWorkers:'block'});await ctx.addInitScript(({role,uid,mode})=>{
 let permission=localStorage.getItem('fixture-push-permission')||(mode==='denied'?'denied':'default'),subscription=null;window.__nativeRequests=0;window.__subscribes=0;
 Object.defineProperty(Notification,'permission',{configurable:true,get:()=>permission});
 Notification.requestPermission=async()=>{window.__nativeRequests++;permission='granted';localStorage.setItem('fixture-push-permission',permission);return permission};
 if(!window.PushManager)window.PushManager=function(){};
 const reg={pushManager:{getSubscription:async()=>{if(!subscription&&localStorage.getItem('fixture-push-subscription')==='1')subscription={endpoint:'https://fcm.googleapis.com/fcm/send/fixture',toJSON:()=>({endpoint:'https://fcm.googleapis.com/fcm/send/fixture',keys:{p256dh:'fixture-p256dh',auth:'fixture-auth'}}),unsubscribe:async()=>{subscription=null;localStorage.removeItem('fixture-push-subscription');return true}};return subscription},subscribe:async options=>{if(options.userVisibleOnly!==true||options.applicationServerKey.length!==65)throw Error('invalid native subscribe options');window.__subscribes++;subscription={endpoint:'https://fcm.googleapis.com/fcm/send/fixture',toJSON:()=>({endpoint:'https://fcm.googleapis.com/fcm/send/fixture',keys:{p256dh:'fixture-p256dh',auth:'fixture-auth'}}),unsubscribe:async()=>{subscription=null;localStorage.removeItem('fixture-push-subscription');return true}};localStorage.setItem('fixture-push-subscription','1');return subscription}}};
 Object.defineProperty(navigator.serviceWorker,'ready',{configurable:true,get:()=>Promise.resolve(reg)});
 sessionStorage.setItem('nargis-install-offer-v2:'+role,'1');if(mode!=='guest')localStorage.setItem('nargis-session-v2',JSON.stringify({access_token:'fixture',refresh_token:'fixture',expires_at:Math.floor(Date.now()/1000)+3600,user:{id:uid}}));
 },{role,uid,mode});const writes=[],errors=[];let businessEligible=mode!=='business-unapproved';await ctx.route('**/*',async r=>{const req=r.request(),u=new URL(req.url());if(u.origin===origin)return r.continue();if(u.origin!=='https://aaaaaaaaaaaaaaaaaaaa.supabase.co')return r.abort();let data=[];if(u.pathname==='/auth/v1/user')data={id:uid,email:'fixture@example.invalid'};if(u.pathname==='/rest/v1/businesses')data=businessEligible?[{id:'20000000-0000-4000-8000-000000000001'}]:[];if(u.pathname.endsWith('/rpc/push_public_key_v1'))data='A'.repeat(87);if(u.pathname.endsWith('/rpc/push_register_v1')){writes.push({body:req.postDataJSON(),auth:req.headers().authorization});data=true;}return r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'},body:JSON.stringify(data)})});const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(origin+entry+home);await p.waitForFunction(()=>typeof window.nargisPushOfferState==='function');const modal=p.locator('dialog.push-offer[open]');
 if(mode==='denied'){
  await p.waitForTimeout(1200);assert.equal(await modal.count(),0);assert.equal(await p.evaluate(()=>window.__nativeRequests),0);assert.deepEqual(writes,[]);
 }else{
  await modal.waitFor();assert.equal(await p.evaluate(()=>window.__nativeRequests),0);assert.deepEqual(writes,[]);
  await modal.locator('#push-offer-enable').click();await modal.waitFor({state:'detached'});
  assert.equal(await p.evaluate(()=>window.__nativeRequests),1);assert.equal(await p.evaluate(()=>window.__subscribes),mode==='guest'||mode==='business-unapproved'?0:1);
  if(mode==='guest'){
   assert.deepEqual(writes,[]);
   await p.evaluate(({uid})=>localStorage.setItem('nargis-session-v2',JSON.stringify({access_token:'fixture',refresh_token:'fixture',expires_at:Math.floor(Date.now()/1000)+3600,user:{id:uid}})),{uid});
   await p.reload();await p.waitForFunction(()=>typeof window.nargisPushOfferState==='function');
  }else if(mode==='business-unapproved'){
   assert.deepEqual(writes,[]);businessEligible=true;await p.reload();await p.waitForFunction(()=>typeof window.nargisPushOfferState==='function');
  }
  if(mode==='business-unapproved'||mode==='guest'){await p.waitForFunction(()=>localStorage.getItem('nargis-push-owner-v1')=== '10000000-0000-4000-8000-000000000001',{timeout:8000});assert.equal(await p.evaluate(()=>window.__subscribes),1);}
  assert.deepEqual(writes,[{body:{p_role:role,p_endpoint:'https://fcm.googleapis.com/fcm/send/fixture',p_p256dh:'fixture-p256dh',p_auth:'fixture-auth',p_enable:true},auth:'Bearer fixture'}]);
  assert.equal(await p.evaluate(()=>window.nargisPushStatus()),'on');
 }
 await ctx.unrouteAll({behavior:'wait'});assert.deepEqual(errors,[]);console.log('PASS V10 push first-open onboarding '+mode+' (permission, local pending subscription, delayed account linking and RPC payload exercised)');await ctx.close();
 }finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
