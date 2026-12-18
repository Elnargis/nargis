const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

const sw=fs.readFileSync('sw.js','utf8');
const startup=fs.readFileSync('startup.js','utf8');
const app=fs.readFileSync('app.js','utf8');
const backend=fs.readFileSync('backend.js','utf8');
const main=fs.readFileSync('src/main.jsx','utf8');
const vite=fs.readFileSync('vite.config.js','utf8');

test('Vite injects per-role initial assets into the service worker manifest',()=>{
 assert.match(vite,/const roleInitialFiles=\{\}/);
 assert.match(vite,/roleInitialFiles\[role\]=/);
 assert.match(vite,/Missing role initial asset marker/);
 assert.match(vite,/JSON\.stringify\(roleInitialFiles\)/);
 assert.equal(vite.includes('const shellMarker'),false);
 assert.match(sw,/const ROLE_INITIAL=\{\}/);
 assert.match(sw,/ACTIVE_ROLE_INITIAL=ROLE_INITIAL\[runtimeRole\]\|\|\[\]/);
 assert.match(sw,/ACTIVE_ROLE_RUNTIME=ROLE_RUNTIME\[runtimeRole\]\|\|null/);
 assert.match(sw,/ACTIVE_ROLE_RUNTIME\?\[ACTIVE_ROLE_RUNTIME\]/);
 assert.match(sw,/SHELL,\.\.\.ACTIVE_ROLE_INITIAL/);
});

test('service worker precaches only the active Pages role entry and manifest',()=>{
 assert.match(sw,/const CACHE='nargis-shell-react-vite-v3'/);
 assert.match(sw,/const ROLE_HTML=runtimeRole==='business'\?'\.\/business\.html':runtimeRole==='control'\?'\.\/control\.html':'\.\/index\.html'/);
 assert.match(sw,/const ROLE_MANIFEST=runtimeRole==='business'\?'\.\/business\.webmanifest':runtimeRole==='control'\?'\.\/control\.webmanifest':'\.\/manifest\.webmanifest'/);
 const shell=sw.match(/const SHELL=\[([\s\S]*?)\];/);
 assert.ok(shell,'role-aware shell list must exist');
 assert.match(shell[1],/ROLE_HTML/);
 assert.doesNotMatch(shell[1],/\.\/(?:business|control)\.html/);
 assert.doesNotMatch(shell[1],/\.\/(?:business|control|manifest)\.webmanifest/);
 assert.match(shell[1],/ROLE_MANIFEST/);
 assert.match(sw,/c\.addAll\(\[\.\.\.SHELL,\.\.\.ACTIVE_ROLE_INITIAL,\.\.\.\(ACTIVE_ROLE_RUNTIME\?\[ACTIVE_ROLE_RUNTIME\]:\[\]\)\]/);
});

test('navigation fetches current HTML before falling back to cache',()=>{
 const start=sw.indexOf('async function navigationResponse(');
 const end=sw.indexOf('async function hdImageResponse(',start);
 assert.ok(start>=0&&end>start);
 const handler=sw.slice(start,end);
  assert.match(handler,/fetch\(request,\{cache:'no-store'\}\)/);
 assert.ok(handler.indexOf('await fetch(')<handler.indexOf('await c.match(key)'));
});

test('startup failure is bounded, visible, recoverable and recorded locally',()=>{
 assert.match(startup,/setTimeout\(\(\)=>fail\('boot-timeout'\),12000\)/);
 assert.match(startup,/تعذر فتح التطبيق/);
 assert.match(startup,/nargis-startup-diagnostic/);
 assert.match(startup,/unhandledrejection/);
 assert.match(startup,/resource-load-failed/);
 assert.match(startup,/manual-retry/);
 assert.match(startup,/safeDiagnosticText/);
 assert.doesNotMatch(startup,/page:location\.pathname,\.\.\.detail/);
 assert.match(startup,/serviceWorker\.getRegistrations/);
 assert.match(startup,/caches\.delete/);
});

test('startup diagnostic text redacts contact details, identifiers and credentials before local storage',()=>{
 const line=startup.split('\n').find(value=>value.includes('const safeDiagnosticText='));
 assert.ok(line,'local diagnostic sanitizer must exist');
 const context={};
 vm.runInNewContext(line+'\nglobalThis.sanitize=safeDiagnosticText;',context);
 const value=context.sanitize('user@example.com 01012345678 123e4567-e89b-12d3-a456-426614174000 Bearer secret-token');
 for(const secret of ['user@example.com','01012345678','123e4567-e89b-12d3-a456-426614174000','secret-token'])assert.equal(value.includes(secret),false,secret+' must be redacted');
 for(const marker of ['[email]','[phone]','[id]','[credential]'])assert.ok(value.includes(marker),marker+' marker must remain');
});

test('API request failures are persisted without query-string or user data',()=>{
 assert.match(backend,/api-request-failed/);
 assert.ok(backend.includes("split('?')"));
});

test('handled legacy loader failures are recorded with their cause',()=>{
 assert.match(main,/boot-load-failed/);
});

test('service worker registration and update failures are recorded',()=>{
 assert.match(app,/service-worker-registration-failed/);
 assert.match(app,/service-worker-update-failed/);
 assert.match(app,/service-worker-install-failed/);
});

test('startup diagnostics are sent centrally in bounded batches without user credentials',()=>{
 assert.match(backend,/functions\/v1\/nargis-startup-diagnostics-v1/);
 assert.match(backend,/sendStartupDiagnostics/);
 assert.match(backend,/nargis-startup-diagnostic/);
 assert.match(backend,/apikey:key/);
 const telemetry=backend.slice(backend.indexOf('async function sendStartupDiagnostics'),backend.indexOf('return {rest,rpc'));
 assert.ok(telemetry.length>0);
 assert.doesNotMatch(telemetry,/Authorization|access_token|refresh_token/);
 assert.match(backend,/startupRetryDelay=Math\.min\(startupRetryDelay\*2,60000\)/);
 assert.match(backend,/startupRetryDelay=1500/);
 assert.match(backend,/setTimeout\(flushStartupDiagnostics,startupRetryDelay\)/);
});
test('central diagnostics endpoint restricts origins, rate and payload and redacts identifiers',()=>{
 const fn=fs.readFileSync('supabase/functions/nargis-startup-diagnostics-v1/index.ts','utf8');
 assert.match(fn,/allowedOrigins/);
 assert.match(fn,/rate\.get\(ip\)/);
 assert.match(fn,/async function readLimitedBody/);
 assert.match(fn,/size > maxBytes/);
 assert.match(fn,/readLimitedBody\(request, 32_768\)/);
 assert.match(fn,/events\.length > 15/);
 assert.match(fn,/\[email\]/);
 assert.match(fn,/\[phone\]/);
 assert.match(fn,/\[credential\]/);
 assert.match(fn,/console\.log\(JSON\.stringify/);
});
