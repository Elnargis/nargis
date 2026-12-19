const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const src=fs.readFileSync('n07.js','utf8');
const ctx=vm.createContext({URLSearchParams});vm.runInContext(src.slice(0,src.indexOf('const callback07'))+src.slice(src.indexOf('const moderationTables'),src.indexOf('async function moderate07'))+'\nglobalThis.callback=confirmationReturn;globalThis.spec=moderationSpec;',ctx);
test('auth return never treats credentials as a route and requires login',()=>assert.equal(ctx.callback('#access_token=not-a-real-token&refresh_token=test&type=signup'),'login'));
test('auth callback error identified without exposing its message',()=>assert.equal(ctx.callback('#error_code=otp_expired&error_description=private'),'error'));
test('normal hash routes unaffected',()=>assert.equal(ctx.callback('#category/jobs'),null));
test('admin moderation approved and suspended filters and pagination',()=>{const x=ctx.spec('community_posts','approved','2');assert.equal(x.params.status,'eq.approved');assert.equal(x.params.offset,'60');assert.equal(x.params.limit,'31');assert.equal(ctx.spec('offers','suspended',0).params.status,'eq.suspended')});
test('admin verification uses business primary key',()=>assert.equal(ctx.spec('business_verifications','all',0).meta.key,'business_id'));
test('admin business moderation search is bounded, Unicode-safe and preserved in route pagination',()=>{
 assert.match(src,/query=query\.replace\(\/\[\^\\p\{L\}\\p\{M\}\\p\{N\}\\s-\]\/gu,' '\)\.replace\(\/\\s\+\/g,' '\)\.trim\(\)\.slice\(0,80\)/);
 assert.match(src,/params\.name='ilike\.\*'\+query\+'\*'/);
 assert.match(src,/const \[page,kind,state='pending',offset='0',searchQuery=''\]/);
 assert.match(src,/moderate07\(v,kind,state,offset,searchQuery\)/);
});
test('invalid table, state and page denied',()=>{assert.throws(()=>ctx.spec('auth.users','all',0));assert.throws(()=>ctx.spec('reports','approved',0));assert.throws(()=>ctx.spec('offers','all',-1));});
const comm=fs.readFileSync('n04.js','utf8').split('function communityCards')[0];const c=vm.createContext({cleanSearch:s=>String(s).trim()});vm.runInContext(comm+'\nglobalThis.feed=feedParams;',c);
test('new job and initiative feeds scoped to approved open posts',()=>{for(const [g,k] of [['jobs','job'],['community','initiative']]){const p=c.feed(g,'n2');assert.equal(p.kind,`in.(${k})`);assert.equal(p.status,'eq.approved');assert.equal(p.closed,'eq.false');assert.equal(p.area_id,'eq.n2')}});
function backend(fetch,stored,location){const map=new Map(stored?[['nargis-session-v2',JSON.stringify(stored)]]:[]);const sandbox=vm.createContext({Date,URLSearchParams,location,fetch,localStorage:{getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)}});vm.runInContext(fs.readFileSync('backend.js','utf8')+'\nglobalThis.api=api;',sandbox);return {api:sandbox.api,map}}
const response=data=>({ok:true,status:200,text:async()=>JSON.stringify(data)});
test('signup targets same HTTPS preview URL without route fragment',async()=>{let called;const {api}=backend(async(url)=>{called=url;return response({id:'test'})},null,{protocol:'https:',origin:'https://nargis-dev-preview.pages.dev',pathname:'/'});assert.equal(await api.signUp('test@example.invalid','password'),false);assert.equal(new URL(called).searchParams.get('redirect_to'),'https://nargis-dev-preview.pages.dev/')});
test('stale refresh cannot overwrite a newer successful login',async()=>{let resolve;const pending=new Promise(r=>resolve=r);const {api,map}=backend(async(url)=>url.includes('grant_type=refresh_token')?pending:url.includes('grant_type=password')?response({access_token:'new-session',refresh_token:'new-refresh',expires_in:3600}):response([]),{access_token:'old',refresh_token:'old-refresh',expires_at:1});const old=api.rest('businesses');const cancelled=assert.rejects(old,/تغيرت جلسة الدخول/);await api.signIn('test@example.invalid','password');resolve(response({access_token:'stale',refresh_token:'stale-refresh',expires_in:3600}));await cancelled;assert.equal(JSON.parse(map.get('nargis-session-v2')).access_token,'new-session')});
