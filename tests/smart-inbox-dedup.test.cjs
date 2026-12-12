'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

const ui=fs.readFileSync('reference-ui.js','utf8');
const backend=fs.readFileSync('backend.js','utf8');
const fnStart=ui.indexOf('window.nargisSmartInbox=async function');
const fnEnd=ui.indexOf('window.nargisSmartNoticeRead=',fnStart);
assert.ok(fnStart>=0&&fnEnd>fnStart,'smart inbox function exists');
const inboxSource=ui.slice(fnStart,fnEnd);
const helperStart=backend.indexOf('function nargisRequestCacheKey');
const helperEnd=backend.indexOf('const api=(()=>{',helperStart);
assert.ok(helperStart>=0&&helperEnd>helperStart,'real request-key helpers exist');
const helpers=vm.runInNewContext(backend.slice(helperStart,helperEnd)+';({nargisRequestInflightKey})');

async function inboxPaths(timestamps){
 const paths=[];
 let now=timestamps[0];
 class FixedDate extends Date {
  constructor(...args){super(...(args.length?args:[now]));}
  static now(){return now;}
 }
 const window={};
 const context={window,Date:FixedDate,document:{body:{dataset:{appRole:'resident'}}},
  api:{user:async()=>({id:'resident-a'}),rest:async(_table,params)=>{paths.push(params.available_at);return [];}}};
 vm.runInNewContext(inboxSource,context);
 for(const timestamp of timestamps){now=timestamp;await window.nargisSmartInbox({id:'resident-a'});}
 return paths;
}

test('smart inbox floors available_at to a fixed 10-second window',async()=>{
 const paths=await inboxPaths([1700000000123,1700000009876,1700000010123]);
 assert.deepEqual(paths,[
  'lte.'+new Date(1700000000000).toISOString(),
  'lte.'+new Date(1700000000000).toISOString(),
  'lte.'+new Date(1700000010000).toISOString()
 ]);
});

test('smart inbox produces the same real in-flight key within a window and a new key in the next window',async()=>{
 const paths=await inboxPaths([1700000000123,1700000009876,1700000010123]);
 const key=(path)=>helpers.nargisRequestInflightKey('resident-a','GET','/rest/v1/smart_notice_inbox_v1?available_at='+encodeURIComponent(path));
 assert.equal(key(paths[0]),key(paths[1]));
 assert.notEqual(key(paths[1]),key(paths[2]));
 assert.doesNotMatch(inboxSource,/available_at:'lte\.'\+new Date\(\)\.toISOString\(\)/);
});
