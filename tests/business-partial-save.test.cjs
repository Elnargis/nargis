'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const backend=fs.readFileSync('reference-ui.js','utf8');
const form=fs.readFileSync('src/business-workspace.jsx','utf8');
const migration=fs.readFileSync('supabase/migrations/20261211140249_nargis_central_sections_v1.sql','utf8');

test('business row success is preserved when directory-section persistence fails',()=>{
 const saved=backend.indexOf('const savedBusiness=rows[0]');
 const draft=backend.indexOf("storage.set('nargis-preview-draft',{})",saved);
 const sections=backend.indexOf("api.rpc('save_business_directory_sections'",draft);
 assert.ok(saved>=0&&draft>saved&&sections>draft,'draft is cleared after the business row is confirmed and before the secondary write');
 assert.match(backend,/NARGIS_BUSINESS_SAVED_DIRECTORY_SECTIONS_FAILED/);
 assert.match(backend,/error\.businessId=savedBusiness\.id/);
 assert.match(backend,/error\.savedBusiness=savedBusiness/);
 assert.match(migration,/save_business_directory_sections\([\s\S]*?\) returns integer/);
});

test('business form prevents duplicate submission after a confirmed partial save',()=>{
 assert.match(form,/partialSaved/);
 assert.match(form,/error\?\.code==='NARGIS_BUSINESS_SAVED_DIRECTORY_SECTIONS_FAILED'/);
 assert.match(form,/disabled=\{saving\|\|partialSaved\}/);
 assert.match(form,/العودة لأنشطتي دون إعادة الإرسال/);
});
