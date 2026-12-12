'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');

test('business and control experience styles are excluded from the resident entry and loaded by their own route modules',()=>{
 const main=fs.readFileSync('src/main.jsx','utf8');
 const business=fs.readFileSync('src/business-routes.jsx','utf8');
 const control=fs.readFileSync('src/control-routes.jsx','utf8');
 assert.doesNotMatch(main,/role-experiences-v2\.css/);
 assert.match(business,/import\s+['"]\.\/role-experiences-v2\.css['"]/);
 assert.match(control,/import\s+['"]\.\/role-experiences-v2\.css['"]/);
});
