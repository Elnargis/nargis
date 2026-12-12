const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync('backend.js','utf8');
test('retired phone authentication methods are absent while contact links remain available',()=>{
 const ctx=vm.createContext({URLSearchParams,Date,localStorage:{getItem:()=>null},fetch:async()=>{throw Error('unexpected request')}});
 vm.runInContext(source+'\nglobalThis.testApi=api;globalThis.contact=nargisPublicContactLinks;',ctx);
 for(const key of ['signInPhone','signUpPhone','redeemPhoneRecovery'])assert.equal(Object.hasOwn(ctx.testApi,key),false);
 assert.equal(ctx.contact('01012345678').tel,'01012345678');
 assert.equal(ctx.contact('01012345678').whatsapp,'201012345678');
 assert.equal(ctx.contact('01312345678'),null);
 assert.equal(typeof ctx.testApi.signInGoogle,'function');
 assert.equal(typeof ctx.testApi.signIn,'function');
 assert.equal(typeof ctx.testApi.recover,'function');
});
test('email form and recovery are shared across the three apps; owner invitation remains explicit',()=>{
 const account=fs.readFileSync('n02.js','utf8'),role=fs.readFileSync('scripts/n29-roles.js','utf8'),recover=fs.readFileSync('n09.js','utf8');
 const auth=account.slice(account.indexOf('async function account(v)'),account.indexOf('const [p,admin]'));
 assert.ok(auth.includes('name="email" type="email"'));
 assert.ok(auth.includes('api.signUp(d.email.trim(),d.password)'));
 assert.ok(auth.includes('api.signIn(d.email.trim(),d.password)'));
 assert.ok(!auth.includes('api.signInPhone')&&!auth.includes('api.signUpPhone')&&!auth.includes('name="phone"'));
 const reset=recover.slice(recover.indexOf('function recover09(v)'),recover.indexOf('async function reset09(v)'));
 assert.ok(reset.includes('id="recover-form"')&&reset.includes('api.recover('));
 assert.ok(!reset.includes('phone-recovery-form'));
 assert.ok(role.includes('claim_first_admin')&&!role.includes('phone-recovery-admin'));
});
