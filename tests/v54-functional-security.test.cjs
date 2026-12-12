'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync('backend.js','utf8');
const response=(data,status=200)=>({ok:status>=200&&status<300,status,text:async()=>data===null?'':JSON.stringify(data)});
function client(fetch){
 const initial={access_token:'old',refresh_token:'refresh-old',expires_at:Date.now()/1000+3600,user:{id:'old-user'}};
 const store=new Map([['nargis-session-v2',JSON.stringify(initial)]]);
 const ctx=vm.createContext({Date,URLSearchParams,localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},fetch});
 vm.runInContext(source+'\nglobalThis.testApi=api;',ctx);return ctx.testApi;
}
test('V5.4 late private REST and RPC responses from an earlier account are rejected',async()=>{
 let release,started=0;const blocked=new Promise(r=>release=r);
 const api=client(async(url)=>{
  if(url.includes('grant_type=password'))return response({access_token:'new',refresh_token:'refresh-new',expires_in:3600,user:{id:'new-user'}});
  if(url.includes('/logout'))return response(null,204);
  started++;return blocked;
 });
 const read=api.rest('account_notices'),rpc=api.rpc('business_rating_feedback',{p_business_id:'fixture'});
 while(started<2)await Promise.resolve();
 await api.signOut();await api.signIn('new@example.invalid','password');
 const check=Promise.all([assert.rejects(read,/تغيرت جلسة الدخول/),assert.rejects(rpc,/تغيرت جلسة الدخول/)]);
 release(response([{private:'earlier account'}]));await check;
});
test('V5.4 a transport failure on write is not reported as saved or automatically retried',async()=>{
 let calls=0;const api=client(async()=>{calls++;throw new TypeError('Failed to fetch')});
 await assert.rejects(api.rest('account_notices',{id:'eq.1'},{method:'PATCH',body:{is_read:true}}),e=>e.code==='NARGIS_NETWORK'&&/تعذر تأكيد نتيجة العملية/.test(e.message));
 assert.equal(calls,1);assert.equal(api.hasSession(),true);
 await assert.rejects(api.rest('account_notices'),e=>e.code==='NARGIS_NETWORK'&&/تحقق من الإنترنت/.test(e.message));
});
test('V5.4 malformed success bodies and invalid endpoint paths fail closed',async()=>{
 let calls=0;const api=client(async()=>{calls++;return {ok:true,status:200,text:async()=>'<html>unexpected</html>'}});
 await assert.rejects(api.rest('../auth/v1/user'),/مسار بيانات غير صالح/);assert.equal(calls,0);
 await assert.rejects(api.rest('businesses'),e=>e.code==='NARGIS_BAD_RESPONSE');assert.equal(calls,1);
});
test('Admin ad preview is inline and route state is bounded',()=>{
 const nav=fs.readFileSync('src/smart-navigation.jsx','utf8');
 const core=fs.readFileSync('src/navigation-core.jsx','utf8');
 const admin=fs.readFileSync('src/ads-admin.jsx','utf8');
 const preview=admin.slice(admin.indexOf('function AdPlacementPreview('),admin.indexOf('function AdEditor('));
 assert.match(preview,/className="home-ad-frame"/);
 assert.match(preview,/<AdCreative row=\{row\}/);
 assert.match(nav,/<AdCreative row=\{row\} playing=/);
 assert.doesNotMatch(preview,/<a\s|window\.open|location\.(href|hash)|nargisAppHref/);
 const helper=core.match(/function rememberRoute\(map,key,value\)\{[^\n]+\}/)[0];
 const map=new Map();const remember=vm.runInNewContext('('+helper+')');
 for(let i=0;i<500;i++)remember(map,'route'+i,i);
 assert.equal(map.size,80);assert.equal(map.get('route499'),499);assert.equal(map.has('route0'),false);
});

test('V5.4 role routing matrix rejects every foreign administration and merchant route family',()=>{
 const src=fs.readFileSync('scripts/n29-roles.js','utf8');
 const code=src.slice(src.indexOf(' const role='),src.indexOf(' function chrome()'));
 const roles=['resident','business','control'];
 for(const role of roles){
  const ctx=vm.createContext({document:{body:{dataset:{appRole:role}}},location:{hostname:'elnargis.pages.dev'},nargisNamedHost:()=>true});
  vm.runInContext(code+'\nglobalThis.check=permits;globalThis.merchantRoutes=[...merchant];globalThis.adminRoutes=[...admin];',ctx);
  for(const p of ctx.merchantRoutes)assert.equal(ctx.check(p,'#'+p+'/business'),role==='business',role+' '+p);
  for(const p of ctx.adminRoutes)assert.equal(ctx.check(p,'#'+p),role==='control',role+' '+p);
  for(const p of ['account','notices','account-requests','account-export'])assert.equal(ctx.check(p,'#'+p),true);
  for(const p of ['recover','reset-password','auth-return'])assert.equal(ctx.check(p,'#'+p),false);
  assert.equal(ctx.check('photo','#photo/post'),role==='resident');
  assert.equal(ctx.check('category','#category/requests'),role!=='control');
 }
});
