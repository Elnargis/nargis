'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');

test('each HTML page uses a role-bound bootstrap; shared root extraction remains separately measured',()=>{
  const cases=[['index.html','resident'],['business.html','business'],['control.html','control']];
  for(const [html,role] of cases){
    assert.ok(read(html).includes('src="/src/entries/'+role+'.jsx"'),html+' must load its own entry module');
    assert.match(read('src/entries/'+role+'.jsx'),new RegExp("mountNargisApp\\('"+role+"'\\)"));
  }
  const main=read('src/main.jsx');
  assert.match(main,/export function mountNargisApp\(role\)/);
  assert.match(main,/document\.body\.dataset\.appRole!==role/);
  assert.doesNotMatch(main,/createRoot\(document\.getElementById\('root'\)\)\.render\(<AppShell\/>\)/);
});
