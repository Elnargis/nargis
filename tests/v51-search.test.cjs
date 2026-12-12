'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('n03.js','utf8').split('function itemCards(')[0];
const context=vm.createContext({businessFields:'id,name,description'});
vm.runInContext(source,context);
const query=(q,type='catalog_items')=>vm.runInContext('queryParams('+JSON.stringify(type)+',{q:'+JSON.stringify(q)+'})',context);
test('V5.1 Arabic search strips vowel marks, keeps the literal product and parent visibility guards',()=>{
 const p=query('زَيْت');
 assert.match(p.or,/name\.ilike\.\*زيت\*/);
 assert.equal(p.available,'eq.true');
 assert.equal(p.status,'eq.approved');
 assert.equal(p['businesses.status'],'eq.approved');
 assert.equal(p['businesses.paused'],'eq.false');
 assert.match(p.select,/businesses!inner/);
});
test('V5.1 Arabic spelling alternatives and order-independent words',()=>{
 const p=query('ألبان طازجة');
 assert.match(p.and,/^\(or\(/);
 assert.match(p.and,/ألبان/);
 assert.match(p.and,/البان/);
 assert.match(p.and,/طازجه/);
 assert.match(p.and,/\),or\(/);
 const q=query('زيتون زيت');
 assert.match(q.and,/زيتون/);
 assert.match(q.and,/زيت/);
});
test('V5.1 query syntax cannot be injected by search input',()=>{
 const p=query('زيت),status.eq.suspended,*');
 assert.equal(p.status,'eq.approved');
 assert.doesNotMatch(p.and||p.or,/status\.eq\.suspended/);
});
