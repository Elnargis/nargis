'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {blake3}=require('@noble/hashes/blake3');
const payload=JSON.parse(fs.readFileSync('payload/index.json','utf8'));
assert.equal(payload.commit,'5753417d341a5b0ee0bac802c69619c4e12ca3cc');
const domains={resident:'elnargis.pages.dev',business:'nargis-business.pages.dev',control:'nargis-admin.pages.dev'};
const bundle=Object.keys(payload.manifest).find(p=>/^\/build\/main-.*\.js$/.test(p));
assert.ok(bundle);
const sha=(body,ext)=>Buffer.from(blake3(body.toString('base64')+ext)).toString('hex').slice(0,32);
async function check(host,role){
 const base='https://'+host;
 const manifest=payload.named[role].manifest;
 async function get(path,ext,expected){
  let r;for(let attempt=0;attempt<3;attempt++){r=await fetch(base+path,{cache:'no-store',signal:AbortSignal.timeout(15000),redirect:'follow'});if(r.status<500||attempt===2)break;console.warn(host+path+' HTTP '+r.status+' retry '+(attempt+1));await r.arrayBuffer();await new Promise(resolve=>setTimeout(resolve,1000*(attempt+1)));}
  assert.equal(r.status,200,host+path);assert.equal(new URL(r.url).host,host,'unexpected origin');
  const body=Buffer.from(await r.arrayBuffer());
  assert.equal(sha(body,ext),expected,host+path+' content hash');
  return {r,body};
 }
 const home=await get('/','html',manifest['/index.html']);
 const csp=home.r.headers.get('content-security-policy')||'';
 assert.ok(csp.includes('tvjghotcgsdzafnkeudn.supabase.co')&&!csp.includes('bgvexegmjzzwjnovikqx.supabase.co'),host+' backend CSP');
 assert.equal(home.r.headers.get('x-content-type-options'),'nosniff');
 assert.equal(home.r.headers.get('x-frame-options'),'DENY');
 const sw=await get('/sw.js','js',manifest['/sw.js']);
 assert.match(sw.r.headers.get('cache-control')||'',/no-store/);
 const js=await get(bundle,'js',manifest[bundle]);assert.ok(js.body.length>0);
 const backend=await get('/backend.js','js',manifest['/backend.js']);
 assert.ok(backend.body.includes('tvjghotcgsdzafnkeudn.supabase.co'));assert.ok(!backend.body.includes('bgvexegmjzzwjnovikqx.supabase.co'));
 for(const alias of ['/business.html','/control.html'])await get(alias,'html',manifest[alias]);
 console.log('PASS deployed '+role+' exact accepted HTML, JS, service worker, backend, headers and role aliases');
}
(async()=>{const results=await Promise.allSettled(Object.entries(domains).map(([role,host])=>check(host,role)));for(const r of results)if(r.status==='rejected')console.error(r.reason);assert.ok(results.every(r=>r.status==='fulfilled'),'one or more published origins failed')})().catch(e=>{console.error(e);process.exitCode=1});
