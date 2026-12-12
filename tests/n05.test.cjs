const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const ctx=vm.createContext({names:{approved:'منشور'},Date});vm.runInContext(fs.readFileSync('n05.js','utf8').split('async function needUser')[0]+'\nglobalThis.f={groupState,eventCounts,groupFilters,reportTargets};',ctx);
test('group campaign open and unmet',()=>assert.equal(ctx.f.groupState({ends_at:'2030-01-01',joined_count:1,target:2},0),'جاري التجميع'));
test('closed campaign distinguishes met and unmet',()=>{assert.equal(ctx.f.groupState({ends_at:'2020-01-01',joined_count:3,target:2},Date.now()),'اكتمل الهدف');assert.equal(ctx.f.groupState({ends_at:'2020-01-01',joined_count:1,target:2},Date.now()),'لم يكتمل الهدف')});
test('analytics counts only recognized event types',()=>assert.equal(JSON.stringify(ctx.f.eventCounts([{event:'view'},{event:'view'},{event:'contact'},{event:'fake'}])),JSON.stringify({view:2,contact:1,catalog:0})));
test('group filter approved active and local',()=>{const p=ctx.f.groupFilters('n2');assert.equal(p.status,'eq.approved');assert.equal(p['businesses.status'],'eq.approved');assert.equal(p['businesses.area_id'],'eq.n2');assert.match(p.ends_at,/^gt\./)});
test('report targets fixed allowlist',()=>assert.deepEqual(Object.keys(ctx.f.reportTargets),['business_id','post_id','offer_id','catalog_id']));
