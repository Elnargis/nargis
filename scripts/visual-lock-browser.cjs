'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const origin='http://127.0.0.1:4173',api='https://bgvexegmjzzwjnovikqx.supabase.co';
const out=path.resolve('visual-evidence');fs.mkdirSync(out,{recursive:true});
async function main(){
 const browser=await chromium.launch();
 try{
  for(const width of [360,390,430,1280]){
   const ctx=await browser.newContext({viewport:{width,height:width>600?900:844},deviceScaleFactor:1,isMobile:width<600,hasTouch:width<600,serviceWorkers:'block'});
   const page=await ctx.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await ctx.route(api+'/**',route=>['GET','OPTIONS'].includes(route.request().method())?route.continue():route.abort());
   const read=page.waitForResponse(r=>r.url().startsWith(api+'/rest/v1/businesses?')&&r.request().method()==='GET',{timeout:25000});
   await page.goto(origin+'/index.html#home');await page.locator('.app-splash').waitFor({state:'detached',timeout:25000});
   const response=await read;assert.equal(response.status(),200,'real business query');
   await page.locator('.resident-business-skeleton').first().waitFor({state:'hidden',timeout:15000});
   assert.equal(await page.locator('.lock-category-image').count(),6);
   for(const img of await page.locator('.lock-category-image,.lock-logo,.resident-offer-link>img').all()){await img.evaluate(e=>e.decode());assert.ok(await img.evaluate(e=>e.naturalWidth>0));}
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'horizontal overflow '+width);
   assert.ok(await page.locator('#nav').isVisible());assert.deepEqual(errors,[]);
   assert.ok(await page.evaluate(()=>{const copy=document.querySelector('.resident-offer-copy').getBoundingClientRect(),card=document.querySelector('.resident-offer-link').getBoundingClientRect();return copy.right<=card.right+1&&copy.left>=card.left+card.width*.48;}),'hero text stays on its own half');
   await page.screenshot({path:path.join(out,'resident-'+width+'.png'),fullPage:true,animations:'disabled'});
   console.log('PASS live resident '+width+'px, six decoded reference tiles, no horizontal overflow');
   if(width===390){
    await page.locator('.resident-category').filter({hasText:'البقالة والتموين'}).click();
    await page.locator('.resident-directory').waitFor();await page.waitForFunction(()=>document.querySelector('.directory-filter-rail button[aria-pressed=true]')?.textContent?.includes('سوبر ماركت'));
    await page.locator('.resident-business-skeleton').first().waitFor({state:'hidden',timeout:15000});await page.waitForFunction(()=>document.querySelector('.resident-directory .resident-empty,.resident-directory .directory-result-grid'));await page.screenshot({path:path.join(out,'resident-directory.png'),fullPage:true,animations:'disabled'});
    await page.reload();await page.locator('.resident-directory').waitFor();
    await page.goto(origin+'/index.html#offers-ui');await page.locator('.app-splash').waitFor({state:'detached',timeout:25000});await page.locator('.resident-offers').waitFor();await page.waitForFunction(()=>document.querySelector('.resident-offers .resident-empty,.resident-offers .offers-count'));await page.screenshot({path:path.join(out,'resident-offers.png'),fullPage:true,animations:'disabled'});
    for(const [role,entry,hash,label] of [['business','business.html','mine','النرجس بيزنس'],['control','control.html','admin-center','إدارة النرجس']]){
     await page.goto(origin+'/'+entry+'#'+hash);await page.locator('.app-splash').waitFor({state:'detached',timeout:25000});
     await page.locator('.role-home-message').waitFor({timeout:15000});assert.match(await page.locator('.role-home-message').innerText(),/سجّل الدخول|الحساب غير/);
     assert.ok(await page.locator('.lock-role-brand').innerText()===label);
     await page.screenshot({path:path.join(out,role+'-signedout.png'),fullPage:true,animations:'disabled'});
     assert.equal(await page.locator('#region').count(),1);assert.equal(await page.locator('#region').isVisible(),false);
     await page.goto(origin+'/'+entry+'#account');await page.locator('#auth-form').waitFor({timeout:20000});await page.locator('.lock-auth-brand').waitFor();
     await page.locator('.app-splash').waitFor({state:'detached',timeout:25000});
     assert.equal(await page.locator('.lock-auth-brand strong').innerText(),label);
     assert.ok(await page.locator('.lock-auth-brand').evaluate(e=>e.getBoundingClientRect().top<220),'login brand should appear in the first viewport');
     assert.ok(await page.locator('#auth-form input[name=email]').evaluate(e=>e.getBoundingClientRect().top<450),'login fields should appear without scrolling');
     if(role==='control')assert.equal(await page.locator('#auth-form button[value=signup]').count(),0);
     assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
     await page.screenshot({path:path.join(out,role+'-login.png'),fullPage:true,animations:'disabled'});
     await page.reload();await page.locator('#auth-form').waitFor({timeout:20000});
     assert.deepEqual(errors,[],'uncaught browser errors in '+role);
     console.log('PASS '+role+' branded signed-out and login views, refresh (no actual login)');
    }
   }
   await ctx.close();
  }
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e.stack);process.exitCode=1});
