'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('n03.js','utf8').split('function itemCards(')[0];
const fullSource=fs.readFileSync('n03.js','utf8');
const context=vm.createContext({businessFields:'id,name,description'});
vm.runInContext(source,context);
const query=(q,type='catalog_items',cursor=undefined)=>vm.runInContext('queryParams('+JSON.stringify(type)+',{q:'+JSON.stringify(q)+',cursor:'+JSON.stringify(cursor)+'})',context);
test('V5.1 Arabic search strips vowel marks, keeps the literal product and parent visibility guards',()=>{
 const p=query('زَيْت');
 assert.match(p.or,/name\.ilike\.\*زيت\*/);
 assert.equal(p.available,'eq.true');
 assert.equal(p.status,'eq.approved');
 assert.equal(p['businesses.status'],'eq.approved');
 assert.equal(p['businesses.paused'],'eq.false');
 assert.match(p.select,/businesses!inner/);
});
test('V5.1 Arabic spelling alternatives and order-independent words',()=>{
 const p=query('ألبان طازجة');
 assert.match(p.and,/^\(or\(/);
 assert.match(p.and,/ألبان/);
 assert.match(p.and,/البان/);
 assert.match(p.and,/طازجه/);
 assert.match(p.and,/\),or\(/);
 const q=query('زيتون زيت');
 assert.match(q.and,/زيتون/);
 assert.match(q.and,/زيت/);
});
test('V5.1 query syntax cannot be injected by search input',()=>{
 const p=query('زيت),status.eq.suspended,*');
 assert.equal(p.status,'eq.approved');
 assert.doesNotMatch(p.and||p.or,/status\.eq\.suspended/);
});

test('global discovery search uses cursor stack and preserves visible results while refreshing',()=>{
 assert.match(fullSource,/let page=0,cursorStack=\[null\]/);
 const start=fullSource.indexOf('async function load(){const request=\+\+seq');
 const end=fullSource.indexOf('await load();}',start);
 const loader=fullSource.slice(start,end);
 assert.match(loader,/cursor=cursorStack\[page\]\|\|null/);
 assert.match(loader,/queryParams\(d\.type,\{\.\.\.d,area:region\.value,cursor\}\)/);
 assert.doesNotMatch(loader,/offset/);
 assert.match(loader,/previous=result\.innerHTML/);
 assert.match(loader,/تعذر تحديث النتائج\. ما زالت النتائج السابقة ظاهرة/);
});
test('directory first page omits OFFSET and later pages use created_at plus id cursor',()=>{
 const first=query('','businesses',null);
 assert.equal(first.offset,undefined);
 const cursor={created_at:'2026-12-19T10:00:00.000Z',id:'11111111-1111-4111-8111-111111111111'};
 const next=query('','businesses',cursor);
 assert.equal(next.offset,undefined);
 assert.match(next.or,/created_at\.lt\.2026-12-19T10:00:00\.000Z/);
 assert.match(next.or,/id\.gt\.11111111/);
 assert.equal(next.order,'created_at.desc,id.asc');
});
test('cursor pagination preserves multiword Arabic search filters',()=>{
 const cursor={created_at:'2026-12-19T10:00:00.000Z',id:'11111111-1111-4111-8111-111111111111'};
 const p=query('ألبان طازجة','catalog_items',cursor);
 assert.equal(p.offset,undefined);
 assert.match(p.or,/created_at\.lt/);
 assert.match(p.and,/or\(name\.ilike/);
 assert.match(p.and,/ألبان/);
 assert.match(p.and,/طازجة/);
});
test('directory page keeps independent cursor stacks for businesses, products, offers and posts',()=>{
 const ui=fs.readFileSync('reference-ui.js','utf8');
 assert.match(ui,/const directoryCursorPages=new Map\(\)/);
 assert.match(ui,/directoryCursorState\(cursorKey\)/);
 assert.match(ui,/rememberDirectoryCursor\(cursors,'businesses'/);
 assert.match(ui,/rememberDirectoryCursor\(cursors,source/);
 assert.match(ui,/rememberDirectoryCursor\(cursors,'posts'/);
 const page=ui.slice(ui.indexOf('window.nargisDirectoryPage=async function'),ui.indexOf('window.nargisOffersFeed='));
 assert.doesNotMatch(page,/offset:String\(safePage\*24\)/);
});

test('resident directory selects only fields rendered in business cards',()=>{
 const ui=fs.readFileSync('reference-ui.js','utf8');
 const start=ui.indexOf('async function videoDirectoryRows');
 const end=ui.indexOf('let directoryPageRequestEpoch=0;',start);
 const source=ui.slice(start,end);
 assert.match(source,/params\.select='id,name,description,category_id,area_id,public_phone,status,created_at,public_location,hours_text,service_mode,subcategory_id,business_subcategories\(name\),paused,weekly_hours'/);
 assert.match(source,/select:'created_at,business_id,businesses!inner\(id,name,description,category_id,area_id,public_phone,status,created_at,public_location,hours_text,service_mode,subcategory_id,business_subcategories\(name\),paused,weekly_hours\)'/);
 assert.match(source,/business_subcategories\(name\)/);
 assert.doesNotMatch(source,/businesses!inner\('\+businessFields/);
});
