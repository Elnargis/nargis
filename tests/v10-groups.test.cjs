'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
test('public group browsing allows a validated post-login return only',()=>{
 const source=fs.readFileSync('n13.js','utf8');
 const from=source.indexOf('function validIntent13'),end=source.indexOf('function consumeIntent13');
 const ctx=vm.createContext({validId:()=>false,communityKinds:{},reportTargets:{}});
 vm.runInContext(source.slice(from,end)+'\nglobalThis.check=validIntent13;',ctx);
 for(const hash of ['#groups','#groups/0','#groups/2'])assert.equal(ctx.check(hash),true);
 for(const hash of ['#groups/../admin','#groups/2/3','#groups/https:','#groups/-1'])assert.equal(ctx.check(hash),false);
 assert.match(source,/if\(!\['store','groups'\]\.includes\(page\)&&validIntent13\(href\)&&!api.hasSession\(\)\)/);
});
test('group login CTA stores only the current group page',()=>{
 const source=fs.readFileSync('n05.js','utf8');
 const from=source.indexOf('async function groups05('),end=source.indexOf('async function loyalty05(',from);
 assert.match(source.slice(from,end),/data-group-login/);
 assert.match(source.slice(from,end),/if\(current\(v\)\)storage.set\('nargis-auth-intent13','#groups\/'\+p\)/);
});
