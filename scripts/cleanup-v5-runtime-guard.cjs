'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const runtime=fs.readFileSync('dist/legacy-runtime.js');
const version=crypto.createHash('sha256').update(runtime).digest('hex').slice(0,16);
const url='./legacy-runtime.js?v='+version;
for(const f of ['index.html','business.html','control.html']){
 const html=fs.readFileSync('dist/'+f,'utf8');
 assert.ok(html.includes('href="'+url+'"'),f+' runtime fingerprint missing');
}
const sw=fs.readFileSync('dist/sw.js','utf8');
assert.ok(sw.includes("'"+url+"'"));
assert.ok(!sw.includes("'./legacy-runtime.js'"));
assert.match(fs.readFileSync('dist/_headers','utf8'),/\/legacy-runtime\.js\n\s+Cache-Control: no-cache, no-store, must-revalidate/);
console.log('PASS V5 versioned preload, service worker and cache policy; runtime bytes='+runtime.length+' version='+version);
