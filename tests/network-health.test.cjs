'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');

test('G05 checks the Nargis Data API with a public key and a bounded, non-sensitive read',()=>{
 const backend=fs.readFileSync('backend.js','utf8');
 assert.match(backend,/async function healthCheck\(\{signal\}=\{\}\)/);
 assert.match(backend,/\/rest\/v1\/app_sections\?select=id&limit=1/);
 assert.match(backend,/headers:\{apikey:key,Accept:'application\/json'\}/);
 assert.match(backend,/cache:'no-store',credentials:'omit'/);
 assert.match(backend,/\.\.\.\(signal\?\{signal\}:\{\}\)/);
 assert.match(backend,/if\(!response\.ok\)/);
 assert.match(backend,/if\(!Array\.isArray\(payload\)\)/);
 assert.match(backend,/window\.nargisCheckServiceHealth=options=>api\.healthCheck\(options\)/);
});

test('G05 only probes while visible, responds to connectivity changes and cancels stale work',()=>{
 const main=fs.readFileSync('src/main.jsx','utf8');
 const component=main.slice(main.indexOf('function NetworkStatus('),main.indexOf('function selectedNav('));
 assert.match(component,/document\.visibilityState==='hidden'/);
 assert.match(component,/navigator\.onLine===false/);
 assert.match(component,/addEventListener\('online'/);
 assert.match(component,/addEventListener\('offline'/);
 assert.match(component,/addEventListener\('visibilitychange'/);
 assert.match(component,/addEventListener\('nargis-boot-ready'/);
 assert.match(component,/controller\?\.abort\(\)/);
 assert.ok(component.includes('setTimeout(()=>{timedOut=true;active.abort();},5000)'));
 assert.ok(component.includes('else{controller?.abort();lastCheckAt=0;}'));
 assert.match(component,/else\{controller\?\.abort\(\);lastCheckAt=0;\}/);
 assert.match(component,/removeEventListener\('visibilitychange'/);
 assert.doesNotMatch(component,/setInterval\(/);
 assert.match(component,/30000/);
});

test('G05 presents a recoverable, accessible status without blocking application use',()=>{
 const main=fs.readFileSync('src/main.jsx','utf8');
 const css=fs.readFileSync('src/styles.css','utf8');
 assert.match(main,/<NetworkStatus ready=\{legacyReady\}\/>/);
 assert.match(main,/role="status" aria-live="polite"/);
 assert.match(main,/إعادة المحاولة/);
 assert.match(css,/\.network-status-banner/);
});
