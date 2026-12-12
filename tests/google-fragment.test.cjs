const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync('backend.js','utf8');
function boot(hash,host='elnargis.pages.dev',stored=null){
 const window={},changes=[],pending='nargis-session-v2:google-pkce:https://bgvexegmjzzwjnovikqx.supabase.co',tab=new Map([[pending,'pending']]),local=new Map(stored?[['nargis-session-v2',JSON.stringify(stored)]]:[]);
 const location={hostname:host,protocol:'https:',origin:'https://'+host,pathname:'/',search:'',hash};
 const ctx=vm.createContext({window,location,history:{replaceState:(_a,_b,p)=>changes.push(p)},URLSearchParams,Date,sessionStorage:{removeItem:k=>tab.delete(k)},localStorage:{getItem:k=>local.get(k),setItem:(k,v)=>local.set(k,v),removeItem:k=>local.delete(k)},fetch:()=>{throw Error('unexpected fetch')}});
 vm.runInContext(source+'\nglobalThis.a=api;',ctx);return {window,changes,tab,pending,api:ctx.a};
}
for(const host of ['elnargis.pages.dev','nargis-business.pages.dev','nargis-admin.pages.dev']){
 test(host+' cleans OAuth fragment error and permits retry',()=>{const s=boot('#error=access_denied&error_description=private-provider-message',host);assert.deepEqual(s.changes,['/#account']);assert.match(s.window.nargisGoogleReturn,/تعذر إكمال الدخول بجوجل/);assert.ok(!s.window.nargisGoogleReturn.includes('private-provider-message'));assert.ok(!s.tab.has(s.pending));assert.equal(s.api.hasSession(),false)});
 test(host+' rejects unexpected fragment tokens without destroying existing session',()=>{const s=boot('#access_token=untrusted&refresh_token=untrusted&type=recovery',host,{access_token:'existing',refresh_token:'existing-refresh',expires_at:Date.now()/1000+3600});assert.deepEqual(s.changes,['/#account']);assert.equal(s.api.hasSession(),true);assert.ok(!s.tab.has(s.pending));});
}
test('isolated legacy recovery remains available for compatibility',()=>{const s=boot('#type=recovery&access_token=fixture','nargis-dev-preview.pages.dev');assert.deepEqual(s.changes,['/#reset-password']);assert.equal(s.api.hasSession(),false);assert.equal(s.window.nargisGoogleReturn,undefined)});
