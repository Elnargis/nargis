'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const directory=fs.readFileSync('src/resident-directory-workspace.jsx','utf8');
const filters=fs.readFileSync('src/resident-commerce-filters.jsx','utf8');

test('directory result identity includes query, category, sort, page, and region',()=>{
 assert.match(directory,/JSON\.stringify\(\[q,cat,sort,page,area\]\)/);
 assert.match(directory,/old=>old\.state==='ready'&&old\.requestKey===requestKey/);
 assert.match(directory,/old\.requestKey===requestKey\s*\?\{\.\.\.old,refreshing:false,refreshError:true,errorMessage\}/);
 assert.match(directory,/nargisDirectoryPage\(\{q,cat,sort,page,area,signal:controller\.signal\}\)/);
});

test('directory category filters expose loading, retryable error, and ready states',()=>{
 assert.match(directory,/setFiltersState\('loading'\)/);
 assert.match(directory,/setFiltersState\('ready'\)/);
 assert.match(directory,/setFiltersState\('error'\)/);
 assert.match(directory,/filtersRetry\]\)/);
 assert.match(filters,/filtersState==='loading'/);
 assert.match(filters,/filtersState==='error'/);
 assert.match(filters,/onClick=\{retryFilters\}/);
});

test('specialty choices are deduplicated by stable identifier',()=>{
 assert.match(filters,/new Map\(\[\.\.\.filters\.filter/);
 assert.match(filters,/\.map\(item=>\[item\.id,item\]\)\)\.values\(\)/);
});

test('filter dialog has a programmatic heading and taxonomy recovery feedback',()=>{
 assert.match(filters,/aria-labelledby="commerce-filter-title"/);
 assert.match(filters,/id="commerce-filter-title"/);
 assert.match(filters,/taxonomyState==='loading'/);
 assert.match(filters,/taxonomyState==='error'/);
});

test('empty directory state distinguishes search, category, and unfiltered recovery',()=>{
 assert.match(directory,/q\.trim\(\)\?'مفيش نتائج لبحثك':cat\?'مفيش أنشطة في التصنيف ده':'مفيش أنشطة منشورة حاليًا'/);
 assert.match(directory,/مسح البحث والفلاتر/);
 assert.match(directory,/تحديث النتائج/);
});
