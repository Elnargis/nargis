'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const sw=fs.readFileSync('dist/sw.js','utf8');
const lazy=JSON.parse(sw.match(/const LAZY_CHUNKS=(\[[^;]*\]);/)[1]);
const shell=sw.match(/const SHELL=\[([^;]*)\];/)[1];
assert.ok(lazy.length>=5);
for(const file of lazy){assert.ok(fs.existsSync(path.join('dist',file)));assert.ok(!shell.includes("'"+file+"'"),'eager precache '+file);}
for(const name of ['ads-admin','growth-v1','growth-admin','broadcast-admin','rating-feedback'])assert.ok(lazy.some(f=>f.includes('/'+name+'-')),'missing '+name);
const initial=fs.readdirSync('dist/build').filter(f=>f.endsWith('.js')&&!lazy.includes('./build/'+f));
assert.ok(initial.length);
const bytes=files=>files.reduce((n,f)=>n+fs.statSync(path.join('dist',f)).size,0);
console.log('PASS V6 role-route split: initial_js_bytes='+bytes(initial.map(f=>'build/'+f))+' deferred_js_bytes='+bytes(lazy)+' chunks='+lazy.join(','));
