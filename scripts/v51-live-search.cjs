'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync('n03.js','utf8').split('function itemCards(')[0];
const ctx=vm.createContext({businessFields:'id,name,description'});
vm.runInContext(source,ctx);
async function run(){
 const base=process.env.NARGIS_LIVE_SEARCH_URL,key=process.env.NARGIS_LIVE_SEARCH_KEY;
 assert.equal(base,'https://tvjghotcgsdzafnkeudn.supabase.co');
 assert.ok(key?.startsWith('sb_publishable_'));
 const params=vm.runInContext("queryParams('catalog_items',{q:'زيت',area:'n1'})",ctx);
 params.limit='25';
 const r=await fetch(base+'/rest/v1/catalog_items?'+new URLSearchParams(params),{headers:{apikey:key,Accept:'application/json'},signal:AbortSignal.timeout(15000)});
 assert.equal(r.status,200,'actual public catalog query');
 const rows=await r.json();
 assert.ok(Array.isArray(rows)&&rows.some(x=>x.name==='زيت'&&x.businesses?.name==='الحاوي'&&x.status==='approved'&&x.available===true),'actual public oil product and parent shop not returned');
 console.log('PASS V5.1 real anonymous REST search زيت -> الحاوي, approved and available');
}
run().catch(e=>{console.error(e.message);process.exitCode=1});
