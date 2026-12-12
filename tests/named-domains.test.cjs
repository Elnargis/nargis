const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync('backend.js','utf8');
const origins={resident:'https://elnargis.pages.dev',business:'https://nargis-business.pages.dev',control:'https://nargis-admin.pages.dev'};
function client(url){
 const calls=[],ctx=vm.createContext({location:new URL(url),URLSearchParams,Date,localStorage:{getItem:()=>null,setItem(){},removeItem(){}},fetch:async(url,o)=>{calls.push({url,...o});return {ok:true,status:200,text:async()=>'{}'}}});
 vm.runInContext(source+'\nglobalThis.testApi=api;globalThis.href=nargisAppHref;',ctx);return {ctx,calls};
}
test('named apps keep all navigation and recovery on the intended role origins',async()=>{
 for(const origin of Object.values(origins)){
  const {ctx,calls}=client(origin+'/');
  for(const [role,target] of Object.entries(origins))assert.equal(ctx.href(role,'#account'),target+'/#account');
  await ctx.testApi.signUp('qa@example.invalid','test-password');
  await ctx.testApi.recover('qa@example.invalid');
  await ctx.testApi.resendConfirmation('qa@example.invalid');
  for(const c of calls)assert.equal(new URL(c.url).searchParams.get('redirect_to'),origin+'/');
 }
});
test('local preview and lookalike hosts cannot activate named-app routing',()=>{
 for(const url of ['http://127.0.0.1:4173/index.html','https://nargis-dev-preview.pages.dev/','https://elnargis.pages.dev.example.org/']){
  const {ctx}=client(url);assert.equal(ctx.href('business','#mine'),'business.html#mine');
 }
});
test('named static manifests preserve role separation and exact approved project names',()=>{
 const payload=fs.readFileSync('scripts/pages-preview-payload.cjs','utf8'),roles=fs.readFileSync('scripts/n29-roles.js','utf8');
 const start=payload.indexOf('const named='),end=payload.indexOf("fs.writeFileSync(path.join(out,'index.json')",start);
 const ctx=vm.createContext({index:{manifest:{'/index.html':'R','/business.html':'B','/control.html':'C','/backend.js':'A'}}});
 vm.runInContext(payload.slice(start,end),ctx);
 const named=ctx.index.named;
 for(const [role,key] of Object.entries({resident:'R',business:'B',control:'C'})){
  assert.equal(named[role].project,new URL(origins[role]).hostname.split('.')[0]);
  assert.equal(named[role].branch,'main');
  for(const entry of ['/index.html','/business.html','/control.html'])assert.equal(named[role].manifest[entry],key);
  assert.equal(named[role].manifest['/backend.js'],'A');
 }
 assert.equal(ctx.index.manifest['/business.html'],'B');
 assert.match(roles,/!permits\(p,h\).*location\.hash='#'\+entry\[role\]/);
 assert.match(roles,/!permits\(p,h\)\)a\.hidden=true/);
});
