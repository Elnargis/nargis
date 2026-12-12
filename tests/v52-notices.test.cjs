'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('notices-v52.js','utf8');
const uid='10000000-0000-4000-8000-000000000001', other='10000000-0000-4000-8000-000000000002',shop='20000000-0000-4000-8000-000000000001',shop2='20000000-0000-4000-8000-000000000002',post='30000000-0000-4000-8000-000000000001',post2='30000000-0000-4000-8000-000000000002',offer='40000000-0000-4000-8000-000000000001';
const now=new Date().toISOString(), earlier=new Date(Date.now()-3600000).toISOString();
function fixture(role,rows){
 const calls=[],events={},store=new Map();let session=true;
 const window={addEventListener:(name,fn)=>events[name]=fn,dispatchEvent:e=>events[e.type]?.()};
 const ctx=vm.createContext({window,document:{body:{dataset:{appRole:role}}},Event:class{constructor(type){this.type=type}},localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},validId:s=>/^[0-9a-f-]{36}$/i.test(s),queryParams:()=>({status:'eq.approved','businesses.status':'eq.approved','businesses.paused':'eq.false',starts_at:'lte.'+now,ends_at:'gt.'+now}),api:{hasSession:()=>session,rest:async(t,p)=>{calls.push({t,p});return typeof rows[t]==='function'?await rows[t](p):rows[t]||[]},rpc:async(name,args)=>{calls.push({t:name,p:args});return (rows.ratings||[]).filter(x=>x.business_id===args.p_business_id)}}});
 vm.runInContext(source,ctx);
 return {window,ctx,calls,logout(){session=false;events['nargis-auth-changed']()}};
}
test('V5.2 Arabic match is specific, diacritic tolerant and not a substring',()=>{
 const f=fixture('business',{}); const match=vm.runInContext('noticeMatchesV52',f.ctx);
 assert.equal(match({title:'محتاج زَيْت زيتون',description:''},[{name:'زيت زيتون'}]).name,'زيت زيتون');
 assert.equal(match({title:'محتاج زيتون',description:''},[{name:'زيت'}]),undefined);
 assert.equal(match({title:'محتاج زيت',description:''},[{name:'زيت زيتون'}]),undefined);
 assert.equal(match({title:'مطلوب الخدمة',description:''},[{name:'خدمة'}]),undefined);
});
test('V5.2 merchant sees matching nearby unanswered request only; read state and cache are account scoped',async()=>{
 const f=fixture('business',{businesses:[{id:shop,area_id:'n1'},{id:shop2,area_id:'n2'}],catalog_items:[{business_id:shop,name:'زيت'},{business_id:shop2,name:'لبن'}],community_posts:[{id:post,kind:'request',area_id:'n1',title:'محتاج زيت',description:'',created_at:now},{id:post2,kind:'request',area_id:'n2',title:'محتاج لبن',description:'',created_at:now}],request_replies:[{post_id:post2,business_id:shop2}]});
 const rows=await f.window.nargisRelevantV52({id:uid});assert.equal(rows.length,1);assert.equal(rows[0].key,'request:'+post);assert.equal(rows[0].seen,false);assert.match(rows[0].detail,/زيت/);
 assert.equal(f.calls.find(c=>c.t==='businesses').p.owner_id,'eq.'+uid);
 assert.equal(f.calls.find(c=>c.t==='community_posts').p.author_id,'neq.'+uid);
 const before=f.calls.length;assert.equal(f.window.nargisMarkRelevantV52(uid,'business',rows[0].key),true);
 assert.equal((await f.window.nargisRelevantV52({id:uid}))[0].seen,true);assert.equal(f.calls.length,before);
 assert.equal((await f.window.nargisRelevantV52({id:other}))[0].seen,false);
 f.logout();assert.equal((await f.window.nargisRelevantV52({id:uid})).length,0);
});
test('V5.2 resident sees offers from favorites and urgent posts in own area',async()=>{
 const f=fixture('resident',{favorites:[{business_id:shop,created_at:earlier}],profiles:[{area_id:'n1'}],offers:[{id:offer,business_id:shop,title:'عرض زيت',created_at:now,businesses:{name:'محل'}}],community_posts:[{id:post,kind:'urgent_service',area_id:'n1',title:'مطلوب سباك',created_at:now},{id:post2,kind:'urgent_service',area_id:'n2',title:'بعيد',created_at:now}]});
 const rows=await f.window.nargisRelevantV52({id:uid});assert.equal(rows.length,2);assert.ok(rows.some(x=>x.key==='offer:'+offer));assert.ok(rows.some(x=>x.key==='urgent:'+post));assert.ok(!rows.some(x=>x.key==='urgent:'+post2));
 assert.equal(f.calls.find(c=>c.t==='favorites').p.user_id,'eq.'+uid);assert.equal(f.calls.find(c=>c.t==='profiles').p.id,'eq.'+uid);
 assert.equal(f.calls.find(c=>c.t==='offers').p.business_id,'in.('+shop+')');
});
test('V5.2 control does not fetch unrelated discovery feeds',async()=>{const f=fixture('control',{});assert.equal((await f.window.nargisRelevantV52({id:uid})).length,0);assert.equal(f.calls.length,0)});

test('V5.2 forced refresh replaces stale cached empty feed',async()=>{const rows={businesses:[{id:shop,area_id:'n1'}],catalog_items:[{business_id:shop,name:'زيت'}],community_posts:[]};const f=fixture('business',rows);assert.equal((await f.window.nargisRelevantV52({id:uid})).length,0);rows.community_posts=[{id:post,kind:'request',area_id:'n1',title:'محتاج زيت',description:'',created_at:now}];assert.equal((await f.window.nargisRelevantV52({id:uid})).length,0);assert.equal((await f.window.nargisRelevantV52({id:uid},true))[0].key,'request:'+post)});
test('V5.2 rating alerts are limited to own shops and do not contain private reasons',async()=>{const f=fixture('business',{businesses:[{id:shop,name:'الحاوي',area_id:'n1'}],ratings:[{business_id:shop,updated_at:earlier,reason:'PRIVATE REASON'},{business_id:shop2,updated_at:earlier,reason:'OTHER SHOP'}]});const rows=await f.window.nargisRelevantV52({id:uid});assert.equal(rows.length,1);assert.equal(rows[0].key,'rating:'+shop+':'+Date.parse(earlier));assert.equal(rows[0].href,'#rating-feedback/'+shop);assert.doesNotMatch(JSON.stringify(rows),/PRIVATE REASON|OTHER SHOP/);assert.equal(f.window.nargisMarkRelevantV52(uid,'business',rows[0].key),true);assert.equal((await f.window.nargisRelevantV52({id:uid}))[0].seen,true)});

test('V5.3 concurrent reads share one network refresh per account and role',async()=>{
 const f=fixture('resident',{favorites:[],profiles:[{area_id:'n1'}]});
 const results=await Promise.all(Array.from({length:100},()=>f.window.nargisRelevantV52({id:uid})));
 assert.ok(results.every(x=>x.length===0));
 assert.equal(f.calls.filter(x=>x.t==='favorites').length,1);
 assert.equal(f.calls.filter(x=>x.t==='profiles').length,1);
 assert.equal(f.calls.filter(x=>x.t==='community_posts').length,1);
 console.log('PERF V5.3 100 concurrent callers -> 3 simulated REST requests');
});
test('V5.3 simultaneous forced refreshes share work; auth change drops pending results',async()=>{
 const rows={businesses:[{id:shop,name:'محل',area_id:'n1'}],catalog_items:[{business_id:shop,name:'زيت'}],community_posts:[{id:post,kind:'request',area_id:'n1',title:'محتاج زيت',description:'',created_at:now}]};
 const f=fixture('business',rows);
 const results=await Promise.all(Array.from({length:20},()=>f.window.nargisRelevantV52({id:uid},true)));
 assert.ok(results.every(x=>x[0]?.key==='request:'+post));
 assert.equal(f.calls.filter(x=>x.t==='businesses').length,1);
 const pending=f.window.nargisRelevantV52({id:uid},true);f.logout();assert.equal((await pending).length,0);
});
test('V5.3 matching stress: full bounded feed, replies and repeated refreshes',async()=>{
 const id=(prefix,n)=>prefix+'0000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const shops=Array.from({length:12},(_,i)=>({id:id('2',i),name:'محل '+i,area_id:i%2?'n2':'n1'}));
 const products=Array.from({length:120},(_,i)=>({business_id:shops[i%12].id,name:'زيت نوع'+i}));
 const posts=Array.from({length:40},(_,i)=>({id:id('3',i),kind:'request',area_id:i%2?'n2':'n1',title:'محتاج زيت نوع'+i,description:'',created_at:now}));
 const replies=posts.flatMap(p=>shops.map(b=>({post_id:p.id,business_id:b.id}))).filter(r=>r.post_id!==posts[0].id||r.business_id!==shops[0].id);
 const f=fixture('business',{businesses:shops,catalog_items:products,community_posts:posts,request_replies:replies});
 const timings=[];
 for(let i=0;i<25;i++){const start=performance.now();const result=await f.window.nargisRelevantV52({id:uid},true);timings.push(performance.now()-start);assert.equal(result.length,1);assert.equal(result[0].key,'request:'+posts[0].id);}
 timings.sort((a,b)=>a-b);
 console.log('PERF V5.3 isolated matching 12 shops / 120 products / 40 posts / 479 replies, 25 runs, p95='+timings[23].toFixed(2)+'ms');
});

test('V5.3 a superseded poll cannot replace or return stale notifications',async()=>{
 let release;const blocked=new Promise(r=>release=r);let n=0;
 const f=fixture('resident',{favorites:[],profiles:[{area_id:'n1'}],community_posts:()=>++n===1?blocked:[{id:post,kind:'urgent_service',area_id:'n1',title:'خدمة عاجلة',created_at:now}]});
 const older=f.window.nargisRelevantV52({id:uid});
 while(n===0)await Promise.resolve();
 const latest=await f.window.nargisRelevantV52({id:uid},true);assert.equal(latest.length,1);
 release([]);
 assert.equal((await older)[0]?.key,'urgent:'+post);
 assert.equal((await f.window.nargisRelevantV52({id:uid}))[0]?.key,'urgent:'+post);
});
