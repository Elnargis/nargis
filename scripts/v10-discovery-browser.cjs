'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const origin='http://127.0.0.1:4173';
const bid='20000000-0000-4000-8000-000000000001';
const business={id:bid,name:'فني اختبار معزول',description:'اختبار',category_id:'services',area_id:'n1',status:'approved',paused:false,created_at:'2026-01-01T00:00:00Z'};
const id=n=>'30000000-0000-4000-8000-'+String(n).padStart(12,'0');
const items=[{id:id(1),business_id:bid,kind:'product',name:'منتج اختباري اقتصادي',description:'اختبار',price:30,available:true,status:'approved',businesses:business},{id:id(2),business_id:bid,kind:'product',name:'منتج اختباري أعلى سعرا',description:'اختبار',price:70,available:true,status:'approved',businesses:business}];
const offer={id:id(3),business_id:bid,title:'عرض اختباري',description:'اختبار',price:20,old_price:40,status:'approved',starts_at:'2020-01-01T00:00:00Z',ends_at:'2099-01-01T00:00:00Z',businesses:business};
(async()=>{const b=await chromium.launch();try{
 const ctx=await b.newContext({viewport:{width:360,height:780},serviceWorkers:'block'}),violations=[],errors=[],requests=[];let failOffers=true;
 await ctx.route('**/*',async r=>{const req=r.request(),u=new URL(req.url()),method=req.method();if(u.origin===origin)return r.continue();if(u.origin!=='https://aaaaaaaaaaaaaaaaaaaa.supabase.co')return r.abort();
 const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'};const json=(data,status=200)=>r.fulfill({status,headers,contentType:'application/json',body:JSON.stringify(data)});
 if(method==='OPTIONS')return r.fulfill({status:204,headers});
 const q=u.searchParams,table=u.pathname.split('/').pop();if(method!=='GET'){if(!['record_smart_ad_v1','record_search_interest_v2'].includes(table))violations.push('unexpected write '+table);return json([]);}
 if(['catalog_items','offers'].includes(table)&&q.get('order')==='price.asc,id.asc'){
  requests.push(table);for(const [k,v] of Object.entries({status:'eq.approved','businesses.status':'eq.approved','businesses.paused':'eq.false',price:'not.is.null',limit:'24'}))if(q.get(k)!==v)violations.push(table+' '+k+' '+q.get(k));
  if(!(q.get('or')||q.get('and')||'').includes('اختبار'))violations.push('missing search predicate');
  if(table==='catalog_items'){if(q.get('available')!=='eq.true')violations.push('unavailable product filter');return json(items);}
  if(!q.get('starts_at')?.startsWith('lte.')||!q.get('ends_at')?.startsWith('gt.'))violations.push('offer dates filter');
  if(failOffers){failOffers=false;return json({message:'fixture error'},503);}return json([offer]);
 }
 if(table==='business_availability'&&q.get('state')==='eq.available'){
  requests.push('urgent');for(const [k,v] of Object.entries({'businesses.status':'eq.approved','businesses.paused':'eq.false','businesses.category_id':'in.(services,delivery)',limit:'25',offset:'0'}))if(q.get(k)!==v)violations.push('urgent '+k+' '+q.get(k));
  if(!q.get('expires_at')?.startsWith('gt.'))violations.push('expired availability not excluded');return json([{business_id:bid,state:'available',expires_at:'2099-01-01T00:00:00Z',businesses:business}]);
 }
 return json([]);});
 const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin+'/#compare');await page.locator('#compare12 input').fill('اختبار');await page.locator('#compare12 button').click();
 await page.getByText('تعذر البحث. حاول مرة أخرى.',{exact:true}).waitFor();await page.locator('#compare12 button').click();
 await page.getByRole('link',{name:offer.title,exact:true}).waitFor();
 assert.deepEqual(await page.locator('#compare-results12 article h2').allTextContents(),[items[0].name,items[1].name,offer.title]);
 assert.equal(requests.filter(x=>x==='offers').length,2);
 await page.evaluate(()=>location.hash='#urgent-now');await page.getByRole('heading',{name:'صنايعية متاحين الآن',exact:true}).waitFor();
 await page.getByRole('heading',{name:business.name,exact:true}).waitFor();await page.getByRole('link',{name:'اطلب خدمة',exact:true}).waitFor();
 assert.equal(requests.filter(x=>x==='urgent').length,1);assert.deepEqual(violations,[]);assert.deepEqual(errors,[]);
 console.log('PASS V10 COMPARE: approved/available/date/price filters, error and retry; fixture ordering');
 console.log('PASS V10 URGENT: approved active providers, expiry, safe service links');
 await ctx.close();
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
