const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const backend=fs.readFileSync('backend.js','utf8'),demo=fs.readFileSync('demo.js','utf8'),legacy=fs.readFileSync('reference-ui.js','utf8'),roles=fs.readFileSync('scripts/n29-roles.js','utf8'),account=fs.readFileSync('n02.js','utf8'),app=fs.readFileSync('src/main.jsx','utf8')+fs.readFileSync('src/control-home-workspace.jsx','utf8');
test('official domains always show real data even when an old demo preference exists',()=>{
 const named=backend.slice(backend.indexOf('const nargisAppOrigins='),backend.indexOf('function nargisAppHref('));
 const predicates=demo.split('\n').filter(l=>l.startsWith('const demoAllowed=')||l.startsWith('const demoOn=')).join('\n');
 for(const host of ['elnargis.pages.dev','nargis-business.pages.dev','nargis-admin.pages.dev','localhost','nargis-dev-preview.pages.dev']){
  const ctx=vm.createContext({location:{hostname:host},storage:{get:()=>true}});
  vm.runInContext(named+predicates+'\nglobalThis.active=demoOn();',ctx);
  assert.equal(ctx.active,host==='localhost'||host==='nargis-dev-preview.pages.dev',host);
 }
 assert.match(demo,/if\(!demoAllowed\(\)\)\{n\?\.remove\(\);return;\}/);
 assert.match(demo,/!demoAllowed\(\)&&\['demo-store','preview-business'\]/);
 assert.match(legacy,/demoAllowed\(\)\?'<button[^\n]*id="video-toggle-demo"/);
});
test('admin onboarding is explicit, does not request a new claim for existing members',()=>{
 assert.match(account,/data-admin-member="\$\{admin.length\?'yes':'no'\}"/);
 assert.match(roles,/role==='control'.*pageOf\(location.hash\)==='account'/);
 assert.match(roles,/await api.rpc\('v5_admin_access_status',\{\}\)/);
 assert.match(roles,/if\(state==='owner_invited'\)button\([^\n]*claim_first_admin/);
 assert.match(roles,/if\(state!=='super_admin'\)return;/);
 assert.match(roles,/api.rpc\('v5_decide_admin',/);
 assert.match(app,/صلاحية الإدارة|دعوة الإدارة/);
});
test('email callback boot and delivery errors stay coherent',()=>{
 assert.match(account,/email_address_not_authorized/);
 assert.match(account,/over_email_send_rate_limit/);
 assert.match(app,/setRouteHash\(location.hash\|\|'#'\+app.start\);\s*(?:setBootError\(false\);\s*)?setLegacyReady\(true\)/);
});
