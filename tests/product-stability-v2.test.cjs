const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const main=fs.readFileSync('src/main.jsx','utf8');
const business=fs.readFileSync('src/business-workspace.jsx','utf8');
const nav=fs.readFileSync('src/navigation-core.jsx','utf8');
test('invalid edit URLs cannot turn into create requests',()=>{
 const expression=business.match(/const editId=(.*);/)[1];
 const decode=routeHash=>vm.runInNewContext(expression,{routeHash,decodeURIComponent});
 assert.equal(decode('#business/new'),'');
 assert.equal(decode('#edit/'),'__invalid__');
 assert.equal(decode('#edit/%ZZ'),'__invalid__');
 assert.equal(decode('#edit/123'),'123');
});
test('role-aware return routes',()=>{
 const expression=nav.match(/const defaultHash=(.*?);/)[1];
 const home=role=>vm.runInNewContext('('+expression+')()',{document:{body:{dataset:{appRole:role}}}});
 assert.equal(home('resident'),'#home');
 assert.equal(home('business'),'#mine');
 assert.equal(home('control'),'#admin-center');
});
test('merchant input and asynchronous saves use the correct route',()=>{
 assert.match(business,/value=\{\(type==='offers'\?item.title:item.name\)\?\?''\}/);
 assert.match(business,/await window.nargisSaveBusiness\(editId,form\);if\(location.hash===routeHash\)/);
 assert.match(business,/await window.nargisSaveBusinessItem\(type,businessId,itemId,item\);if\(location.hash===routeHash\)/);
});
test('admin ad refresh keeps unrelated editor keys stable',()=>{
 const admin=fs.readFileSync('src/ads-admin.jsx','utf8');
 assert.match(admin,/key=\{r\.slot\+'-'\+\(slotVersions\[r\.slot\]\|\|0\)\}/);
 assert.match(admin,/hidden=\{selected!==r\.slot\}/);
 assert.match(admin,/setSlotVersions\(v=>\(\{\.\.\.v,\[slot\]:\(v\[slot\]\|\|0\)\+1\}\)\)/);
 assert.match(admin,/تعذر تحديث المعاينة/);
});
