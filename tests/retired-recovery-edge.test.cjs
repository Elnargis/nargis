const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
test('retired recovery Edge Function has no privileged handler and responds 410',async()=>{
 const dir='supabase/functions/nargis-phone-recovery/';
 assert.equal(fs.existsSync(dir+'handler.mjs'),false);
 const source=fs.readFileSync(dir+'index.ts','utf8').replace('(request: Request)','(request)');
 assert.doesNotMatch(source,/SERVICE_ROLE_KEY|\/auth\/v1\/admin|recoveryHandler/);
 let handler;vm.runInNewContext(source,{Deno:{serve:fn=>{handler=fn}},Response});
 const retired=await handler({method:'POST'});
 assert.equal(retired.status,410);assert.equal((await retired.json()).error,'phone_recovery_retired');
 assert.equal(retired.headers.get('cache-control'),'no-store');
 assert.equal((await handler({method:'OPTIONS'})).status,204);
});
