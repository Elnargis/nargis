'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
test('legacy ad target rejects prototype keys without changing valid links',()=>{
 const source=fs.readFileSync('src/smart-navigation.jsx','utf8');
 const fn=source.match(/export function adHref\(ad\)\{[^\n]+\}/)[0].replace('export ','');
 const uid='11111111-1111-4111-8111-111111111111';
 const adHref=vm.runInNewContext('('+fn+')',{URL,uuid:/^[0-9a-f-]{36}$/i});
 for(const target_kind of ['constructor','toString','__proto__','valueOf','unknown'])assert.equal(adHref({target_kind,target_value:uid}),null);
 assert.equal(adHref({target_kind:'business',target_value:uid}),'#store/'+uid);
});
test('role guarded pages have separate dynamic imports, not static imports',()=>{
 const main=fs.readFileSync('src/main.jsx','utf8')+fs.readFileSync('src/business-routes.jsx','utf8')+fs.readFileSync('src/control-routes.jsx','utf8');
 for(const f of ['ads-admin','growth-v1','growth-admin','broadcast-admin','rating-feedback']){
  assert.ok(main.includes("import('./"+f+".jsx')"));
  assert.doesNotMatch(main,new RegExp("from ['\x22]\\./"+f+"\\.jsx"));
 }
 assert.match(main,/routeHash==='#ads-admin'&&<LazyRoute/);
 assert.match(main,/routeHash==='#growth'&&<LazyRoute/);
});
