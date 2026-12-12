const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('n14.js','utf8'),account=fs.readFileSync('n02.js','utf8');
const types=['businesses','catalog_items','offers','community_posts','request_replies','business_verifications','loyalty_programs','group_campaigns','entity_photos'];
const start=source.indexOf('function appealTypesForRole14('),end=source.indexOf('async function decisions14(',start);
const ctx=vm.createContext({appealTypes14:types});vm.runInContext(source.slice(start,end)+'\nglobalThis.typesFor=appealTypesForRole14;',ctx);
test('moderation decisions show only the current app content types',()=>{
 assert.deepEqual(Array.from(ctx.typesFor('resident')),['community_posts','entity_photos']);
 assert.deepEqual(Array.from(ctx.typesFor('business')),types.filter(t=>t!=='community_posts'));
 assert.deepEqual(Array.from(ctx.typesFor('control')),[]);
 assert.match(account,/#decisions\/community_posts\/0/);
 assert.ok(source.includes("params['community_posts.author_id']='eq.'+u.id"));
 assert.ok(source.includes("params['businesses.owner_id']='eq.'+u.id"));
 assert.ok(source.includes("params.entity_type='in.('+types.join(',')+')'"));
});
