'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const {blake3}=require('@noble/hashes/blake3');
const payload=JSON.parse(fs.readFileSync('payload/index.json','utf8'));
assert.equal(payload.commit,'2db7dec3ff01f88420635b00b7c00820e0f0adb7');
const hosts={resident:['elnargis.pages.dev','db846a85.elnargis.pages.dev'],business:['nargis-business.pages.dev','2b4abb37.nargis-business.pages.dev'],control:['nargis-admin.pages.dev','3cbc40d9.nargis-admin.pages.dev']};
const sha=(body,ext)=>Buffer.from(blake3(body.toString('base64')+ext)).toString('hex').slice(0,32);
const digest=body=>crypto.createHash('sha256').update(body).digest('hex').slice(0,16);
async function check(host,role){
 const manifest=payload.named[role].manifest;
 async function get(path,ext,hash){let r;for(let attempt=0;attempt<3;attempt++){r=await fetch('https://'+host+path,{cache:'no-store',signal:AbortSignal.timeout(15000),redirect:'follow'});if(r.status<500||attempt===2)break;await r.arrayBuffer();await new Promise(resolve=>setTimeout(resolve,1000*(attempt+1)));}assert.equal(r.status,200,host+path);assert.equal(new URL(r.url).host,host);const body=Buffer.from(await r.arrayBuffer());assert.equal(sha(body,ext),hash,host+path+' hash');return {r,body};}
 const home=await get('/','html',manifest['/index.html']);const html=home.body.toString('utf8');assert.match(home.r.headers.get('content-security-policy')||'',/tvjghotcgsdzafnkeudn\.supabase\.co/);assert.doesNotMatch(home.r.headers.get('content-security-policy')||'',/bgvexegmjzzwjnovikqx/);assert.equal(home.r.headers.get('x-frame-options'),'DENY');
 const v=html.match(/href="\.\/legacy-runtime\.js\?v=([0-9a-f]{16})"/)?.[1];assert.ok(v);
 const runtime=await get('/legacy-runtime.js?v='+v,'js',manifest['/legacy-runtime.js']);assert.equal(digest(runtime.body),v);assert.match(runtime.r.headers.get('cache-control')||'',/no-store/);assert.ok(runtime.body.includes('tvjghotcgsdzafnkeudn.supabase.co'));assert.ok(!runtime.body.includes('bgvexegmjzzwjnovikqx.supabase.co'));
 const common=runtime.body.toString('utf8');assert.ok(common.includes('nargisPushOfferState'));for(const f of ['audit06','moderate07','admin07','moderationSpec','exactReview15','adminAccounts15','accountHistory15','taxonomy13','verify15','catalogTools13','merchantInbox12','memberSearch16','videoHome','videoDirectory','videoOfferData','videoOfferPhoto','videoOfferPrices','videoOffers','videoReturnScroll','videoMoveNotice','videoEditorial','videoCardDecor','videoEmpty','videoFilterOpen','videoChipList','videoMaintenance','videoIntro'])assert.doesNotMatch(common,new RegExp('(?:async )?function '+f+'\\('));
 const sw=await get('/sw.js','js',manifest['/sw.js']);const source=sw.body.toString('utf8');const lazy=JSON.parse(source.match(/const LAZY_CHUNKS=(\[[^;]*\]);/)[1]);const roles=JSON.parse(source.match(/const ROLE_RUNTIME=(\{[^;]*\});/)[1]);assert.equal(lazy.length,7);assert.ok(source.includes('./legacy-runtime.js?v='+v));assert.ok(source.includes('SHELL.push(ROLE_RUNTIME[runtimeRole])'));assert.ok(source.includes('ROLE_ASSETS.has'));
 const shell=source.match(/const SHELL=\[([^;]*)\];/)[1];for(const file of lazy)assert.ok(!shell.includes("'"+file+"'"));
 for(const r of ['business','control']){assert.equal(html.includes('data-legacy-role="'+r+'"'),r===role);const file=roles[r];assert.ok(file);assert.equal(html.includes('href="'+file+'"'),r===role);assert.ok(!shell.includes("'"+file+"'"));if(role===r){const p=file.slice(1),roleCode=await get(p,'js',manifest['/legacy-'+r+'.js']);assert.equal(digest(roleCode.body),p.split('?v=')[1]);assert.match(roleCode.r.headers.get('cache-control')||'',/no-store/);}}
 const js=Object.keys(manifest).filter(p=>p.startsWith('/build/')&&p.endsWith('.js'));await Promise.all(js.map(p=>get(p,'js',manifest[p])));for(const p of Object.keys(manifest).filter(p=>p.startsWith('/build/')&&p.endsWith('.css')))await get(p,'css',manifest[p]);
 for(const alias of ['/business.html','/control.html'])await get(alias,'html',manifest[alias]);
 console.log('PASS V10 PUSH '+role+' '+host+' matching release, role-only preload, '+lazy.length+' lazy chunks, isolated backend');
}
(async()=>{const results=await Promise.allSettled(Object.entries(hosts).flatMap(([role,domains])=>domains.map(host=>check(host,role))));for(const x of results)if(x.status==='rejected')console.error(x.reason);assert.ok(results.every(x=>x.status==='fulfilled'),'live acceptance failed');})().catch(e=>{console.error(e);process.exitCode=1});
