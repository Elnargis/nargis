const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync('n04.js','utf8').split('function communityCards')[0];const ctx=vm.createContext({cleanSearch:s=>String(s).replace(/[^\p{L}\p{N}\s]/gu,' ').trim()});vm.runInContext(source+'\nglobalThis.feed=feedParams;',ctx);
test('request feed is public approved and open only',()=>{const p=ctx.feed('requests','n1');assert.equal(p.kind,'in.(request,urgent_service)');assert.equal(p.status,'eq.approved');assert.equal(p.closed,'eq.false');assert.equal(p.area_id,'eq.n1');});
test('lost and found use one feed',()=>assert.equal(ctx.feed('lost','all').kind,'in.(lost,found)'));
test('urgent has dedicated filter',()=>assert.equal(ctx.feed('urgent','n2').kind,'in.(urgent_service)'));
test('community pagination stable',()=>{const p=ctx.feed('used','all',48);assert.equal(p.offset,'48');assert.equal(p.limit,'24');assert.equal(p.order,'created_at.desc,id.asc');assert.equal(p.area_id,undefined)});
test('invalid group rejected',()=>assert.throws(()=>ctx.feed('bad','all')));
