'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync('backend.js','utf8');
const start=source.indexOf('function nargisStoreRequestCache');
const end=source.indexOf('const api=(()=>{',start);
assert.ok(start>=0&&end>start,'bounded request-cache helper exists');
const store=vm.runInNewContext(source.slice(start,end)+';nargisStoreRequestCache');

test('request cache evicts the oldest entry when it exceeds its fixed bound',()=>{
 const cache=new Map();
 for(let i=0;i<150;i++)store(cache,'key-'+i,{at:i,value:i});
 assert.equal(cache.size,100);
 assert.equal(cache.has('key-0'),false);
 assert.equal(cache.has('key-49'),false);
 assert.equal(cache.has('key-50'),true);
 assert.equal(cache.has('key-149'),true);
});
