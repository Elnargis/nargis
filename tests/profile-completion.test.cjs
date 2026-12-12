const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('n02.js','utf8');
const start=source.indexOf('function buildingDigits02('),end=source.indexOf('function continueAccount02(');
const ctx=vm.createContext({});vm.runInContext(source.slice(start,end)+'\nglobalThis.complete=profileComplete02;',ctx);
test('resident completes name, region, phone and private building number',()=>{
 const good={display_name:'سكان النرجس',contact_phone:'01012345678',area_id:'n1',building_number:'25'};
 assert.equal(ctx.complete(good,'resident'),true);
 for(const key of Object.keys(good))assert.equal(ctx.complete({...good,[key]:''},'resident'),false,key);
 assert.equal(ctx.complete({...good,contact_phone:'01312345678'},'resident'),false);
 assert.equal(ctx.complete({...good,area_id:'all'},'resident'),false);
 assert.equal(ctx.complete({...good,building_number:' '},'resident'),false);
});
test('merchant needs contact but no residential address; admin is not blocked',()=>{
 assert.equal(ctx.complete({display_name:'تاجر',contact_phone:'01112345678'},'business'),true);
 assert.equal(ctx.complete({display_name:'تاجر'},'business'),false);
 assert.equal(ctx.complete(undefined,'control'),true);
});
test('profile form persists only private profile fields and preserves login intent',()=>{
 assert.ok(source.includes('id,display_name,area_id,contact_phone,building_number'));
 assert.ok(source.includes('name="building_number"'));
 assert.ok(source.includes('name="contact_phone"'));
 assert.ok(source.includes('if(!profileComplete02(rows[0],role)){route();return;}'));
 assert.ok(source.includes('needsDetails&&!continueAccount02()'));
});
