'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');

const source=fs.readFileSync('n13.js','utf8');
const start=source.indexOf('async function notices13(');
const end=source.indexOf('async function taxonomy13(',start);
assert.ok(start>=0&&end>start,'real notifications route exists');
const route=source.slice(start,end);

test('notification inbox opens as a feed without settings or preference controls',()=>{
 for(const forbidden of ['push-settings-v1','push-toggle-v1','notice-prefs-v2','notice-prefs-save-v2','nargisNoticePreferencesRead','nargisNoticePreferencesSave','nargisPushStatus','nargisEnablePush','nargisDisablePush']){
  assert.equal(route.includes(forbidden),false,forbidden);
 }
});

test('notification inbox keeps personalized and account notifications visible',()=>{
 for(const required of ['window.nargisSmartInbox(u)','window.nargisRelevantV52(u,true)','window.nargisRoleTasksV51(u)','account_notices','رسائل النرجس','مناسب لك','تحتاج إجراءك','data-smart-read','data-relevant-read','data-read13']){
  assert.ok(route.includes(required),required);
 }
});

test('notification inbox copy describes relevant updates, not preference selection',()=>{
 assert.match(route,/كل التحديثات اللي تهمك وتخص تفاعلاتك في النرجس/);
 assert.doesNotMatch(route,/اختر تنبيهات العروض|التخصصات \(بدون اختيار/);
});
