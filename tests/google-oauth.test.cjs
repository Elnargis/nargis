const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),{webcrypto,createHash}=require('node:crypto');
const source=fs.readFileSync('backend.js','utf8');
function client({suffix='',pending=null,enabled=true,host='elnargis.pages.dev'}={}){
 const loc=new URL('https://'+host+'/'+suffix),calls=[],storage=new Map(),sessions=new Map();let destination='';
 const ctx=vm.createContext({window:{},location:{origin:loc.origin,hostname:loc.hostname,protocol:loc.protocol,pathname:loc.pathname,search:loc.search,hash:loc.hash,assign:x=>{destination=x}},history:{replaceState:(a,b,c)=>{ctx.location.hash=c.slice(c.indexOf('#'));ctx.location.search='';}},URL,URLSearchParams,Date,crypto:webcrypto,TextEncoder,btoa,localStorage:{getItem:k=>sessions.get(k),setItem:(k,v)=>sessions.set(k,v),removeItem:k=>sessions.delete(k)},sessionStorage:{getItem:k=>storage.get(k)||pending,setItem:(k,v)=>storage.set(k,v),removeItem:k=>{storage.delete(k);pending=null}},fetch:async(url,o)=>{calls.push({url,body:o.body?JSON.parse(o.body):null});const data=url.endsWith('/settings')?{external:{google:enabled}}:url.includes('grant_type=pkce')?{access_token:'fixture-access',refresh_token:'fixture-refresh',expires_in:3600,user:{id:'fixture-user'}}:{id:'fixture-user'};return {ok:true,status:200,text:async()=>JSON.stringify(data)}}});
 vm.runInContext(source+'\nglobalThis.testApi=api;',ctx);
 return {ctx,calls,storage,sessions,destination:()=>destination};
}
test('Google authorization uses role-local redirect and matching S256 verifier',async()=>{
 for(const host of ['elnargis.pages.dev','nargis-business.pages.dev','nargis-admin.pages.dev']){
  const c=client({host});await c.ctx.testApi.signInGoogle();
  const u=new URL(c.destination()),p=JSON.parse([...c.storage.values()][0]);
  assert.equal(u.searchParams.get('provider'),'google');
  assert.equal(u.searchParams.get('redirect_to'),'https://'+host+'/');
  assert.equal(u.searchParams.get('code_challenge_method'),'s256');
  assert.equal(u.searchParams.get('code_challenge'),createHash('sha256').update(p.verifier).digest('base64url'));
 }
});
test('Google callback exchanges valid pending code only once and cleans URL',async()=>{
 const pending=JSON.stringify({verifier:'a'.repeat(43),redirect:'https://elnargis.pages.dev/',created:Date.now()});
 const c=client({suffix:'?code=fixture-code',pending});assert.equal((await c.ctx.testApi.user()).id,'fixture-user');assert.equal(c.ctx.location.hash,'#account');assert.equal(c.calls.filter(x=>x.url.includes('grant_type=pkce')).length,1);assert.deepEqual(c.calls[0].body,{auth_code:'fixture-code',code_verifier:'a'.repeat(43)});assert.equal(c.sessions.size,1);
});
test('Unsolicited, expired, cross-origin codes and disabled provider cannot establish session',async()=>{
 for(const pending of [null,JSON.stringify({verifier:'a'.repeat(43),redirect:'https://nargis-admin.pages.dev/',created:Date.now()}),JSON.stringify({verifier:'a'.repeat(43),redirect:'https://elnargis.pages.dev/',created:Date.now()-700000})]){
  const c=client({suffix:'?code=unknown',pending});assert.equal(await c.ctx.testApi.user(),null);assert.equal(c.calls.length,0);assert.equal(c.sessions.size,0);
 }
 const c=client({enabled:false});await assert.rejects(c.ctx.testApi.signInGoogle());assert.equal(c.destination(),'');
});
