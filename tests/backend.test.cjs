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


const mfaFactorId='11111111-1111-4111-8111-111111111111';
const mfaChallengeId='22222222-2222-4222-8222-222222222222';
const adminSession={access_token:'admin-access',refresh_token:'admin-refresh',expires_at:Date.now()/1000+3600,user:{id:'admin-user'}};
test('TOTP enrollment, challenge and verification use the active session and adopt the upgraded tokens',async()=>{
 const {api,calls,map}=setup([
  [200,{id:mfaFactorId,factor_type:'totp',totp:{secret:'SHARED_SECRET',qr_code:'data:image/svg+xml,<svg/>'}}],
  [200,{id:mfaChallengeId}],
  [200,{access_token:'aal2-access',refresh_token:'aal2-refresh',expires_in:3600,user:{id:'admin-user'}}]
 ],adminSession);
 const enrolled=await api.mfaEnroll();
 assert.equal(enrolled.id,mfaFactorId);
 assert.equal((await api.mfaChallenge(mfaFactorId)).id,mfaChallengeId);
 assert.equal(await api.mfaVerify(mfaFactorId,mfaChallengeId,'123456'),true);
 assert.equal(calls.length,3);
 assert.equal(calls[0].url.endsWith('/auth/v1/factors'),true);
 assert.equal(JSON.parse(calls[0].body).factor_type,'totp');
 assert.equal(calls[0].headers.Authorization,'Bearer admin-access');
 assert.match(calls[1].url,/\/challenge$/);
 assert.deepEqual(JSON.parse(calls[2].body),{challenge_id:mfaChallengeId,code:'123456'});
 assert.equal(JSON.parse(map.get('nargis-session-v2')).access_token,'aal2-access');
 assert.equal(JSON.parse(map.get('nargis-session-v2')).refresh_token,'aal2-refresh');
});
test('TOTP factor operations reject malformed identifiers and codes before network access',async()=>{
 const {api,calls}=setup([],adminSession);
 await assert.rejects(api.mfaChallenge('not-a-uuid'));
 await assert.rejects(api.mfaVerify(mfaFactorId,mfaChallengeId,'12345'));
 await assert.rejects(api.mfaVerify(mfaFactorId,'not-a-uuid','123456'));
 assert.equal(calls.length,0);
});
test('pending TOTP factors can be removed but verified factors cannot',async()=>{
 const {api,calls}=setup([
  [200,{all:[{id:mfaFactorId,factor_type:'totp',status:'unverified'}]}],
  [200,null]
 ],adminSession);
 await api.mfaRemovePending(mfaFactorId);
 assert.match(calls[1].url,new RegExp('/auth/v1/factors/'+mfaFactorId+'$'));
 assert.equal(calls[1].method,'DELETE');
 const verified=setup([[200,{all:[{id:mfaFactorId,factor_type:'totp',status:'verified'}]}]],adminSession);
 await assert.rejects(verified.api.mfaRemovePending(mfaFactorId));
 assert.equal(verified.calls.length,1);
});

test('read-only GET retries statement timeout and transient HTTP failures up to three total attempts',async()=>{
 const {api,calls}=setup([[500,{code:'57014',message:'canceling statement due to statement timeout'}],[503,{code:'temporarily unavailable'}],[200,[]]]);
 const rows=await api.rest('businesses');
 assert.equal(rows.length,0);
 assert.equal(calls.length,3);
});
test('read-only GET stops after the third failed attempt and preserves the real SQLSTATE',async()=>{
 const {api,calls}=setup([[500,{code:'57014',message:'timeout'}],[500,{code:'57014',message:'timeout'}],[500,{code:'57014',message:'timeout'}]]);
 await assert.rejects(api.rest('businesses'),error=>error.code==='57014'&&error.status===500);
 assert.equal(calls.length,3);
});
