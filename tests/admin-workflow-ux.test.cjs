'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const control=fs.readFileSync('src/control-home-workspace.jsx','utf8');
const controlCss=fs.readFileSync('src/control-experiences-v2.css','utf8');
const broadcast=fs.readFileSync('src/broadcast-admin.jsx','utf8');
const broadcastCss=fs.readFileSync('src/broadcast-admin.css','utf8');
const sections=fs.readFileSync('src/admin-sections.jsx','utf8');

test('admin dashboard shortcuts are grouped by operational task without dropping destinations',()=>{
 for(const label of ['إدارة الحسابات والأنشطة','جودة المحتوى','الإعلانات والتواصل','المتابعة والحساب'])assert.ok(control.includes(label),label);
 for(const route of ['#admin-accounts/0','#admin-businesses-control/0','#taxonomy','#admin-sections','#ratings-admin','#listing-photo-review/0/approved','#ads-admin','#growth-admin','#broadcast-admin','#admin-control-audit/0','#account'])assert.ok(control.includes(route),route);
 assert.match(control,/control-shortcut-groups/);
 assert.match(controlCss,/control-shortcut-group/);
 assert.match(controlCss,/control-shortcut-group \.control-shortcut:focus-visible/);
 assert.doesNotMatch(control,/control-ad-review-actions/);
});

test('broadcast composer rejects invalid and expired schedules without introducing a product recipient cap',()=>{
 assert.match(broadcast,/scheduleTimestamp=schedule\?new Date\(schedule\)\.getTime\(\):null/);
 assert.match(broadcast,/scheduleTimestamp<=Date\.now\(\)/);
 assert.ok(broadcast.includes('scheduleWindowMs=30*24*60*60*1000'));
 assert.ok(broadcast.includes('scheduleTimestamp>scheduleNow+scheduleWindowMs'));
 assert.ok(broadcast.includes('max={maxSchedule}'));
 assert.ok(broadcast.includes('موعد الإرسال يجب ألا يتجاوز 30 يومًا من الآن'));
 assert.match(broadcast,/min=\{minSchedule\}/);
 assert.match(broadcast,/aria-invalid=\{!!scheduleError\}/);
 assert.match(broadcast,/broadcast-schedule-error/);
 assert.match(broadcast,/broadcast-audience-result/);
 assert.doesNotMatch(broadcast,/\b(?:10000|10000|10_000)\b/);
 assert.match(broadcast,/broadcast-admin\.css/);
 assert.match(broadcastCss,/broadcast-form-section/);
});

test('admin section save is confirmed independently from audit refresh',()=>{
 assert.match(sections,/refreshRequired/);
 assert.match(sections,/saved=await window\.nargisSetSectionVisibility/);
 assert.match(sections,/تم حفظ إظهار القسم، لكن تعذر تحديث سجل التغييرات/);
 assert.match(sections,/تحديث حالة الأقسام وسجل التغييرات/);
 assert.match(sections,/aria-busy=\{busy===section\.id\}/);
 assert.match(controlCss,/admin-section-actions/);
});
