'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const business=fs.readFileSync('src/business-home-workspace.jsx','utf8');
const businessCss=fs.readFileSync('src/merchant-redesign.css','utf8');
const resident=fs.readFileSync('src/resident-home-workspace.jsx','utf8');
const residentCss=fs.readFileSync('src/resident-home.css','utf8');
const icons=fs.readFileSync('src/main.jsx','utf8');

test('merchant activity filters cover live status buckets and handle empty selections',()=>{
 for(const id of ['all','approved','pending','rejected','paused','deleted','other'])assert.ok(business.includes("id:'"+id+"'"),id);
 assert.match(business,/businessFilter==='deleted'/);
 assert.match(business,/businessFilter==='paused'/);
 assert.match(business,/businessFilter==='other'/);
 assert.match(business,/needsAttention/);
 assert.match(business,/مفيش أنشطة بالحالة دي/);
 assert.match(business,/aria-pressed=\{businessFilter===filter\.id\}/);
});

test('merchant activity filters remain touch-friendly and keyboard-visible',()=>{
 assert.match(businessCss,/merchant-business-filters/);
 assert.match(businessCss,/merchant-filter-chip\[aria-pressed="true"\]/);
 assert.match(businessCss,/merchant-filter-chip:focus-visible/);
 assert.match(businessCss,/prefers-reduced-motion/);
 assert.match(icons,/flag:/);
});

test('resident home gives a useful discovery path when no approved activities are available',()=>{
 assert.match(resident,/resident-empty-state/);
 assert.match(resident,/لسه مفيش أنشطة منشورة هنا/);
 assert.match(resident,/href="#directory-ui"/);
 assert.match(residentCss,/resident-empty-state/);
});
