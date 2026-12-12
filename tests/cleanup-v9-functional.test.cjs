'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
test('resident loyalty history is reachable; merchant and control cannot open it',()=>{
 const source=fs.readFileSync('scripts/n29-roles.js','utf8');
 const code=source.slice(source.indexOf(' const role='),source.indexOf(' function chrome()'));
 for(const role of ['resident','business','control']){
  const ctx=vm.createContext({document:{body:{dataset:{appRole:role}}},nargisNamedHost:()=>true,location:{hostname:'example.test'}});
  vm.runInContext(code+'\nglobalThis.allowed=permits;',ctx);
  assert.equal(ctx.allowed('loyalty-history','#loyalty-history/11111111-1111-4111-8111-111111111111/0'),role==='resident');
  assert.equal(ctx.allowed('loyalty-member-search','#loyalty-member-search/11111111-1111-4111-8111-111111111111'),role==='business');
 }
 const source12=fs.readFileSync('n12.js','utf8');
 assert.match(source12,/resident_id:'eq\.'\+u\.id/);
});
test('slow push cleanup cannot clear or revoke a newer login',async()=>{
 const source=fs.readFileSync('backend.js','utf8');
 const initial={access_token:'old-token',refresh_token:'old-refresh',expires_at:Math.floor(Date.now()/1000)+3600,user:{id:'old'}};
 let stored=JSON.stringify(initial),release,guard;const calls=[];
 const ctx=vm.createContext({URLSearchParams,Date,Event,AbortSignal,setTimeout,clearTimeout,localStorage:{getItem:()=>stored,setItem:(_,s)=>stored=s,removeItem:()=>stored=null},sessionStorage:{removeItem(){}},window:{dispatchEvent(){},nargisDisablePush:check=>{guard=check;return new Promise(r=>release=r)}},fetch:async(url,options)=>{calls.push({url,headers:options.headers});return {ok:true,status:200,text:async()=>JSON.stringify({access_token:'new-token',refresh_token:'new-refresh',expires_in:3600,user:{id:'new'}})}}});
 vm.runInContext(source+'\nglobalThis.testApi=api;',ctx);
 const pending=ctx.testApi.signOut();assert.equal(guard(),true);
 await ctx.testApi.signIn('new@example.test','fixture');assert.equal(guard(),false);
 release(true);await pending;
 assert.equal(JSON.parse(stored).user.id,'new');assert.equal(calls.filter(x=>x.url.includes('/logout')).length,0);
});
