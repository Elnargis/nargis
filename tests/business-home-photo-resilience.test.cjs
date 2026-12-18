'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const read=path=>fs.readFileSync(path,'utf8');

const feed=read('src/role-home-feed.jsx');
const home=read('src/business-home-workspace.jsx');
const main=read('src/main.jsx');
const reference=read('reference-ui.js');

test('merchant home feed is metadata-only and never waits for image queries',()=>{
  const start=reference.indexOf('window.nargisRoleHomeFeed=async function(role,{signal}={})');
  assert.notEqual(start,-1,'legacy role feed source must exist');
  const end=reference.indexOf('window.nargisAdminSectionsFeed=',start);
  const source=reference.slice(start,end);
  assert.match(source,/api\.rest\('businesses',[\s\S]*?select:'id,name,status,category_id,area_id,paused,deleted_at'/);
  assert.doesNotMatch(source,/image_b64|listing_photos_v5|nargisApprovedBusinessPhoto|nargisListingPhotoV5/);
  assert.match(source,/api\.sessionUser\(\{timeoutMs:10000/);
  assert.match(source,/api\.rest\('profiles',[\s\S]*?timeoutMs:10000/);
  assert.match(source,/api\.rest\('businesses',[\s\S]*?timeoutMs:10000/);
  assert.match(feed,/const ROLE_HOME_TIMEOUT_MS = 22000/);
  assert.match(home,/feed\.businesses\.map\([\s\S]*?ApprovedBusinessPhoto/);
});

test('business photos are requested only after their card intersects and failures keep a placeholder',()=>{
  assert.match(main,/new IntersectionObserver\(entries=>\{if\(entries\.some\(entry=>entry\.isIntersecting\)\)\{observer\.disconnect\(\);load\(\);\}\}/);
  assert.match(reference,/async function flushApprovedBusinessPhotos/);
  assert.match(reference,/api\.rest\('entity_photos'/);
  assert.match(reference,/function approvedBusinessPhotoBatchCanAbort\(batch\)/);\n  assert.match(reference,/batch\.controller\.abort\(\)/);\n  assert.match(reference,/consumer\.signal\.addEventListener\('abort',consumer\.onAbort,\{once:true\}\)/);
  assert.match(main,/onError=\{\(\)=>setPhoto\(null\)\}/);
});

test('merchant feed errors show a safe Arabic reason and retry triggers a new feed cycle',()=>{
  assert.match(feed,/setFeed\(\{state:'error',message\}\)/);
  assert.match(feed,/retry:\(\)=>\{if\(role==='control'\|\|role==='business'\)clearRoleHomeCache\(\);setReload\(x=>x\+1\);\}/);
  assert.match(home,/feed\.message\|\|'تحقق من الاتصال وحاول مرة أخرى\.'/);
  assert.match(home,/onClick=\{retry\}/);
});
