const {test}=require('node:test'), assert=require('node:assert/strict'), vm=require('node:vm'), fs=require('node:fs');
function setup(replies,stored=null){const map=new Map(stored?[['nargis-session-v2',JSON.stringify(stored)]]:[]),calls=[];const ctx=vm.createContext({Date,URLSearchParams,localStorage:{getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)},fetch:async(url,options)=>{calls.push({url,...options});const [status,data]=replies.shift();return {ok:status>=200&&status<300,status,text:async()=>data===null?'':JSON.stringify(data)}}});vm.runInContext(fs.readFileSync('backend.js','utf8')+'\nglobalThis.apiUnderTest=api;',ctx);return {api:ctx.apiUnderTest,calls,map}}
test('guest can read businesses without access token',async()=>{const {api,calls}=setup([[200,[]]]);await api.rest('businesses',{status:'eq.approved'});assert.equal(calls[0].headers.Authorization,undefined);assert.match(calls[0].url,/status=eq.approved/)});
test('sign-in stores session and attaches bearer',async()=>{const {api,calls,map}=setup([[200,{access_token:'test',refresh_token:'refresh',expires_in:3600,user:{id:'test'}}],[200,[]]]);await api.signIn('test@example.invalid','password');await api.rest('businesses');assert.equal(calls[1].headers.Authorization,'Bearer test');assert.ok(map.has('nargis-session-v2'))});
test('signup without session waits for confirmation',async()=>{const {api}=setup([[200,{id:'test'}]]);assert.equal(await api.signUp('test@example.invalid','password'),false);assert.equal(api.hasSession(),false)});
test('public allowlisted GET bypasses expired-session refresh and sends no bearer token',async()=>{const {api,calls}=setup([[200,[{id:'shops'}]]],{access_token:'expired',refresh_token:'refresh',expires_at:1});const rows=await api.rest('app_sections',{select:'id',is_enabled:'eq.true'},{public:true});assert.equal(rows[0].id,'shops');assert.equal(calls.length,1);assert.match(calls[0].url,/app_sections/);assert.equal(calls[0].headers.Authorization,undefined)});
test('public mode rejects non-allowlisted tables and non-GET methods',async()=>{const {api,calls}=setup([]);await assert.rejects(api.rest('profiles',{}, {public:true}));await assert.rejects(api.rest('app_sections',{}, {method:'POST',body:{},public:true}));assert.equal(calls.length,0)});
test('refresh expired session before request',async()=>{const {api,calls}=setup([[200,{access_token:'new',refresh_token:'rotated',expires_in:3600}],[200,[]]],{access_token:'old',refresh_token:'refresh',expires_at:1});await api.rest('businesses');assert.match(calls[0].url,/refresh_token/);assert.equal(calls[1].headers.Authorization,'Bearer new')});
test('logout revokes session and clears local store',async()=>{const {api,map,calls}=setup([[204,null]],{access_token:'old',refresh_token:'refresh',expires_at:Date.now()/1000+3600});await api.signOut();assert.match(calls[0].url,/logout/);assert.equal(map.size,0)});
test('unauthorized user lookup clears session',async()=>{const {api,map}=setup([[401,{}]],{access_token:'old',refresh_token:'refresh',expires_at:Date.now()/1000+3600});assert.equal(await api.user(),null);assert.equal(map.size,0)});

test('concurrent and repeated verified user lookups share one request for a short window',async()=>{
 const {api,calls}=setup([[200,{id:'test',email:'test@example.invalid'}]],{access_token:'old',refresh_token:'refresh',expires_at:Date.now()/1000+3600,user:{id:'test'}});
 const [first,second]=await Promise.all([api.user(),api.user()]);
 assert.equal(first.id,'test');assert.equal(second.id,'test');
 assert.equal((await api.user()).id,'test');
 assert.equal(calls.length,1);
});
test('verified user cache is invalidated when the login session changes',async()=>{
 const {api,calls}=setup([[200,{id:'first'}],[200,{access_token:'next',refresh_token:'rotated',expires_in:3600,user:{id:'second'}}],[200,{id:'second'}]],{access_token:'old',refresh_token:'refresh',expires_at:Date.now()/1000+3600,user:{id:'first'}});
 assert.equal((await api.user()).id,'first');
 await api.signIn('second@example.invalid','password');
 assert.equal((await api.user()).id,'second');
 assert.equal(calls.length,3);
});
