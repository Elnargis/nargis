'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync('reference-ui.js','utf8');
const start=source.indexOf('window.nargisNoticeDestinationV3=function');
const end=source.indexOf('let pendingNoticeV2',start);
assert.ok(start>=0&&end>start,'real notice destination function exists');
const window={};
vm.runInNewContext('const document={body:{dataset:{appRole:"resident"}}};'+source.slice(start,end),{window});
const route=window.nargisNoticeDestinationV3;
test('notice destinations reject script schemes, data URLs and external origins',()=>{
 for(const input of ['javascript:alert(1)','data:text/html,<script>alert(1)</script>','https://evil.example/phish','http://evil.example','//evil.example/path','\\\\evil.example/path','javascript%3Aalert(1)']){
  assert.equal(route(input,'resident'),'#notices',input);
 }
});
test('notice destinations accept only the existing internal allowlist',()=>{
 const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 for(const input of ['#notices','#home','#offers-ui','#listing/offer/'+id,'#listing/product/'+id,'#store/'+id,'#post/'+id])assert.equal(route(input,'resident'),input);
 assert.equal(route('#admin-center','resident'),'#notices');
 assert.equal(route('#growth','resident'),'#notices');
});
